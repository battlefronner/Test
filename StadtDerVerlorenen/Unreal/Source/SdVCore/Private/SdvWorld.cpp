#include "Sdv/SdvWorld.h"

#include <cerrno>
#include <cstdio>
#include <cstdlib>

namespace sdv
{
	namespace
	{
		// --- Platzhalterwerte (KEIN Canon, spaeter datengetrieben) -------------------------
		constexpr int WorldRelDefeatedByPlayer = -20;
		constexpr int WorldRelDefeatedPlayer = -5;
		constexpr int WorldRelSpared = 10;
		constexpr int WorldControlAfterTakeover = 50;
		constexpr int WorldHealthAfterDefeat = 20;
		constexpr int WorldMaxHealth = 100;
		constexpr int WorldBandageHeal = 40;
		constexpr int64_t WorldTicksRescued = 6;
		constexpr int64_t WorldTicksCaptured = 12;
		constexpr int64_t WorldTicksWounded = 8;
		constexpr int64_t WorldTicksToRecover = 30;
		constexpr int64_t WorldTicksProtectedAfterDefeat = 5;
		const char* const WorldBandageId = "item.proto.verband";

		std::string WorldNextId(WorldState& World, const char* Prefix)
		{
			return std::string(Prefix) + "." + std::to_string(World.NextSequence++);
		}

		void WorldDeliverMessages(WorldState& World)
		{
			std::vector<PendingMessage> Remaining;
			for (const PendingMessage& Msg : World.Messages)
			{
				if (Msg.ArrivalTick <= World.Tick && Msg.DestinationRegionId == World.Player.RegionId)
				{
					World.Journal.push_back(JournalEntry{Msg.EventId, World.Tick, Msg.Channel, Msg.MessageId});
				}
				else
				{
					Remaining.push_back(Msg);
				}
			}
			World.Messages = Remaining;
		}

		bool WorldSquadActive(const SquadState& S) { return !S.bWithdrawn && S.Members > 0; }

		bool WorldParseOrder(const std::string& S, ESquadOrder& Out)
		{
			for (const ESquadOrder O : {ESquadOrder::Halten, ESquadOrder::Folgen, ESquadOrder::Angreifen, ESquadOrder::Rueckzug})
			{
				if (S == ToString(O)) { Out = O; return true; }
			}
			return false;
		}

		NpcRecord WorldMakeNpc(const char* Id, const char* Entity, const char* Faction, const char* Region, double X, double Y,
			const char* Squad = "", bool bHostile = false)
		{
			NpcRecord N;
			N.NpcId = Id; N.EntityId = Entity; N.FactionId = Faction; N.RegionId = Region;
			N.Pos = Vec3{X, Y, 100.0};
			N.Home = N.Pos;
			N.SquadId = Squad;
			N.bHostileToPlayer = bHostile;
			return N;
		}

		// --- Serialisierung: eine Zeile je Datensatz, Felder durch TAB getrennt -------------
		std::string WorldEscape(const std::string& S)
		{
			std::string Out;
			for (const char C : S)
			{
				if (C == '\\') { Out += "\\\\"; }
				else if (C == '\t') { Out += "\\t"; }
				else if (C == '\n') { Out += "\\n"; }
				else if (C == '\r') { Out += "\\r"; }
				else { Out.push_back(C); }
			}
			return Out;
		}

		bool WorldUnescape(const std::string& S, std::string& Out)
		{
			Out.clear();
			for (size_t I = 0; I < S.size(); ++I)
			{
				if (S[I] != '\\') { Out.push_back(S[I]); continue; }
				if (++I >= S.size()) { return false; }
				switch (S[I])
				{
				case '\\': Out.push_back('\\'); break;
				case 't': Out.push_back('\t'); break;
				case 'n': Out.push_back('\n'); break;
				case 'r': Out.push_back('\r'); break;
				default: return false;
				}
			}
			return true;
		}

		std::string WorldLine(const std::vector<std::string>& Fields)
		{
			std::string Out;
			for (size_t I = 0; I < Fields.size(); ++I)
			{
				if (I > 0) { Out.push_back('\t'); }
				Out += WorldEscape(Fields[I]);
			}
			Out.push_back('\n');
			return Out;
		}

		bool WorldToInt(const std::string& S, int64_t& Out)
		{
			if (S.empty()) { return false; }
			char* End = nullptr;
			errno = 0;
			const long long V = std::strtoll(S.c_str(), &End, 10);
			if (errno != 0 || End == nullptr || *End != '\0') { return false; }
			Out = static_cast<int64_t>(V);
			return true;
		}

		bool WorldToInt32(const std::string& S, int& Out)
		{
			int64_t V = 0;
			if (!WorldToInt(S, V) || V < -2147483647LL || V > 2147483647LL) { return false; }
			Out = static_cast<int>(V);
			return true;
		}

		bool WorldToBool(const std::string& S, bool& Out)
		{
			if (S == "1") { Out = true; return true; }
			if (S == "0") { Out = false; return true; }
			return false;
		}

		bool WorldToDouble(const std::string& S, double& Out)
		{
			if (S.empty()) { return false; }
			char* End = nullptr;
			errno = 0;
			Out = std::strtod(S.c_str(), &End);
			return errno == 0 && End != nullptr && *End == '\0';
		}

		std::string WorldB(bool V) { return V ? "1" : "0"; }

		// Verlustfreie Ausgabe (17 signifikante Stellen).
		std::string WorldD(double V)
		{
			char Buffer[64];
			std::snprintf(Buffer, sizeof(Buffer), "%.17g", V);
			return Buffer;
		}

		void WorldPushVec(std::vector<std::string>& F, const Vec3& V)
		{
			F.push_back(WorldD(V.X)); F.push_back(WorldD(V.Y)); F.push_back(WorldD(V.Z));
		}

		bool WorldReadVec(const std::vector<std::string>& F, size_t Index, Vec3& Out)
		{
			return Index + 2 < F.size() && WorldToDouble(F[Index], Out.X) && WorldToDouble(F[Index + 1], Out.Y) &&
				WorldToDouble(F[Index + 2], Out.Z);
		}

		std::string WorldFactionName(const Registry& Reg, const std::string& Id)
		{
			const FactionDef* F = Reg.FindFaction(Id);
			return F != nullptr ? F->CanonName : Id;
		}
	}

	const char* ToString(ESquadOrder Order)
	{
		switch (Order)
		{
		case ESquadOrder::Halten: return "HALTEN";
		case ESquadOrder::Folgen: return "FOLGEN";
		case ESquadOrder::Angreifen: return "ANGREIFEN";
		case ESquadOrder::Rueckzug: return "RUECKZUG";
		}
		return "HALTEN";
	}

	NpcRecord* WorldState::FindNpc(const std::string& NpcId)
	{
		for (NpcRecord& N : Npcs) { if (N.NpcId == NpcId) { return &N; } }
		return nullptr;
	}

	const NpcRecord* WorldState::FindNpc(const std::string& NpcId) const
	{
		for (const NpcRecord& N : Npcs) { if (N.NpcId == NpcId) { return &N; } }
		return nullptr;
	}

	RegionState* WorldState::FindRegion(const std::string& RegionId)
	{
		for (RegionState& R : Regions) { if (R.RegionId == RegionId) { return &R; } }
		return nullptr;
	}

	const RegionState* WorldState::FindRegion(const std::string& RegionId) const
	{
		for (const RegionState& R : Regions) { if (R.RegionId == RegionId) { return &R; } }
		return nullptr;
	}

	const WorldEvent* WorldState::FindEvent(const std::string& EventId) const
	{
		for (const WorldEvent& E : EventLog) { if (E.EventId == EventId) { return &E; } }
		return nullptr;
	}

	SquadState* Skirmish::FindSquad(const std::string& SquadId)
	{
		for (SquadState& S : Squads) { if (S.SquadId == SquadId) { return &S; } }
		return nullptr;
	}

	const SquadState* Skirmish::FindSquad(const std::string& SquadId) const
	{
		for (const SquadState& S : Squads) { if (S.SquadId == SquadId) { return &S; } }
		return nullptr;
	}

	WorldState CreateSliceWorld()
	{
		WorldState W;
		W.Player.RegionId = "proto.stadtzone";
		W.Player.Pos = Vec3{-2000.0, 0.0, 150.0};
		W.Player.Inventory = {"item.proto.waffe", WorldBandageId, WorldBandageId};
		W.Player.Quests["quest.proto.1"] = "AKTIV";

		RegionState Stadt;
		Stadt.RegionId = "proto.stadtzone";
		Stadt.ControllerFactionId = "f01";
		Stadt.Label = "Stadtzone (Prototyp)";
		Stadt.Anchor = Vec3{-3000.0, 0.0, 150.0};
		Stadt.bHasHolding = true;
		Stadt.Holding = Vec3{-5200.0, -1800.0, 150.0};
		W.Regions.push_back(Stadt);

		RegionState Umland;
		Umland.RegionId = "proto.umland";
		Umland.ControllerFactionId = "f17";
		Umland.Label = "Umland (Prototyp)";
		Umland.Anchor = Vec3{1500.0, 350.0, 150.0}; // neben dem Lagerfeuer
		W.Regions.push_back(Umland);

		RegionState Fern;
		Fern.RegionId = "proto.fern_a";
		Fern.ControllerFactionId = "f17";
		Fern.Control = 60;
		Fern.PressureFactionId = "f19";
		Fern.PressurePerTick = 5;
		Fern.NewsDestinationRegionId = "proto.umland";
		Fern.MessengerTravelTicks = 15;
		Fern.Label = "Ferne Region A (Prototyp)";
		W.Regions.push_back(Fern);

		W.Npcs.push_back(WorldMakeNpc("npc.f01.stadtwache.0001", "f01.stadtwache", "f01", "proto.stadtzone", -2600.0, 600.0));
		W.Npcs.push_back(WorldMakeNpc("npc.f01.stadtwache.0002", "f01.stadtwache", "f01", "proto.stadtzone", -3400.0, -700.0));
		W.Npcs.push_back(WorldMakeNpc("npc.f01.stadtwache.0003", "f01.stadtwache", "f01", "proto.stadtzone", -4700.0, -1500.0));
		for (int I = 0; I < 3; ++I)
		{
			W.Npcs.push_back(WorldMakeNpc(("npc.f17.milizsoldat.000" + std::to_string(I + 1)).c_str(), "f17.milizsoldat", "f17",
				"proto.umland", 1600.0 + 150.0 * I, -300.0 + 300.0 * I, "trupp.miliz"));
		}
		for (int I = 0; I < 4; ++I)
		{
			W.Npcs.push_back(WorldMakeNpc(("npc.f19.zombie.000" + std::to_string(I + 1)).c_str(), "f19.zombie", "f19",
				"proto.umland", 4600.0 + 200.0 * (I % 2), -400.0 + 270.0 * I, "trupp.untote", true));
		}
		return W;
	}

	void TogglePerspective(WorldState& World)
	{
		World.Player.Perspective = World.Player.Perspective == EPerspective::FirstPerson ? EPerspective::ThirdPerson : EPerspective::FirstPerson;
	}

	void MovePlayer(WorldState& World, const std::string& RegionId)
	{
		World.Player.RegionId = RegionId;
		WorldDeliverMessages(World);
	}

	bool UseItem(WorldState& World, const std::string& ItemId)
	{
		if (ItemId != WorldBandageId) { return false; }
		std::vector<std::string>& Inv = World.Player.Inventory;
		for (size_t I = 0; I < Inv.size(); ++I)
		{
			if (Inv[I] != ItemId) { continue; }
			Inv.erase(Inv.begin() + static_cast<std::ptrdiff_t>(I));
			World.Player.Health = World.Player.Health + WorldBandageHeal > WorldMaxHealth ? WorldMaxHealth : World.Player.Health + WorldBandageHeal;
			World.Player.bWounded = false;
			return true;
		}
		return false;
	}

	bool RecordEncounter(WorldState& World, const std::string& NpcId, EEncounterOutcome Outcome)
	{
		NpcRecord* Npc = World.FindNpc(NpcId);
		if (Npc == nullptr) { return false; }

		MemoryEntry Memory;
		Memory.Tick = World.Tick;
		Memory.OtherId = "player";
		switch (Outcome)
		{
		case EEncounterOutcome::SpielerSiegt:
			Memory.Kind = "BESIEGT_VON_SPIELER";
			Memory.RelationshipDelta = WorldRelDefeatedByPlayer;
			Npc->bRivalOfPlayer = true;    // ueberlebende Besiegte werden zu Rivalen (Platzhalterregel)
			Npc->bHostileToPlayer = true;  // und tragen den Groll weiter
			break;
		case EEncounterOutcome::SpielerUnterliegt:
			Memory.Kind = "SPIELER_BESIEGT";
			Memory.RelationshipDelta = WorldRelDefeatedPlayer;
			break;
		case EEncounterOutcome::Verschont:
			Memory.Kind = "VOM_SPIELER_VERSCHONT";
			Memory.RelationshipDelta = WorldRelSpared;
			break;
		}
		Npc->RelationshipToPlayer += Memory.RelationshipDelta;
		Npc->Memories.push_back(Memory);
		return true;
	}

	bool ReportPlayerAggression(WorldState& World, const std::string& NpcId)
	{
		const NpcRecord* Victim = World.FindNpc(NpcId);
		if (Victim == nullptr) { return false; }
		const std::string Faction = Victim->FactionId;
		const std::string Region = Victim->RegionId;
		for (NpcRecord& N : World.Npcs)
		{
			if (N.FactionId == Faction && N.RegionId == Region) { N.bHostileToPlayer = true; }
		}
		return true;
	}

	bool ReportNpcIncapacitated(WorldState& World, const std::string& NpcId, bool bByPlayer)
	{
		NpcRecord* Npc = World.FindNpc(NpcId);
		if (Npc == nullptr || Npc->bIncapacitated) { return false; }
		Npc->bIncapacitated = true;
		Npc->RecoverAtTick = World.Tick + WorldTicksToRecover;
		const std::string SquadId = Npc->SquadId; // Kopie: RecordEncounter veraendert keine Vektoren, trotzdem defensiv
		if (bByPlayer) { RecordEncounter(World, NpcId, EEncounterOutcome::SpielerSiegt); }

		if (!World.Battle.SkirmishId.empty() && !SquadId.empty())
		{
			if (SquadState* S = World.Battle.FindSquad(SquadId))
			{
				if (S->Members > 0) { --S->Members; }
				EvaluateSkirmish(World);
			}
		}
		return true;
	}

	DefeatResult ApplyPlayerDamage(WorldState& World, int Amount, const DefeatContext& Context)
	{
		DefeatResult None;
		if (Amount <= 0 || World.Player.Status != EPlayerStatus::Frei || World.Tick < World.Player.ProtectedUntilTick) { return None; }
		World.Player.Health -= Amount;
		if (World.Player.Health > 0) { return None; }
		return ResolvePlayerDefeat(World, Context);
	}

	DefeatResult ResolvePlayerDefeat(WorldState& World, const DefeatContext& Context)
	{
		DefeatResult Result;
		Result.bHappened = true;
		if (!Context.VictorNpcId.empty())
		{
			RecordEncounter(World, Context.VictorNpcId, EEncounterOutcome::SpielerUnterliegt);
		}

		// Ein laufendes Gefecht endet fuer den Spieler; seine Trupps ziehen sich zurueck.
		World.Battle.bTacticalViewOpen = false;
		for (SquadState& S : World.Battle.Squads) { if (S.bPlayerCommand) { S.bWithdrawn = true; } }
		EvaluateSkirmish(World);

		World.Player.Health = WorldHealthAfterDefeat;
		World.Player.bWounded = true;

		const RegionState* Safe = World.FindRegion(Context.SafeRegionId);
		const RegionState* Holding = nullptr;
		for (const RegionState& R : World.Regions)
		{
			if (Holding == nullptr && R.bHasHolding && R.ControllerFactionId == Context.VictorFactionId) { Holding = &R; }
		}

		if (!Context.AllyFactionId.empty() && Safe != nullptr)
		{
			Result.Outcome = EDefeatOutcome::Gerettet;
			Result.TicksPassed = WorldTicksRescued;
			World.Player.Pos = Safe->Anchor;
			World.Player.RegionId = Safe->RegionId;
		}
		else if (Context.bVictorTakesPrisoners && !Context.VictorFactionId.empty())
		{
			Result.Outcome = EDefeatOutcome::Gefangen;
			Result.TicksPassed = WorldTicksCaptured;
			World.Player.Status = EPlayerStatus::Gefangen;
			World.Player.CaptorFactionId = Context.VictorFactionId;
			if (Holding != nullptr)
			{
				World.Player.Pos = Holding->Holding;
				World.Player.RegionId = Holding->RegionId;
			}
		}
		else
		{
			Result.Outcome = EDefeatOutcome::Verletzt;
			Result.TicksPassed = WorldTicksWounded;
			if (const RegionState* Here = World.FindRegion(World.Player.RegionId)) { World.Player.Pos = Here->Anchor; }
		}

		// Platzhalter: Verfolger lassen ab und kehren zu ihrem Ausgangspunkt zurueck,
		// damit die Niederlage nicht sofort erneut eintritt.
		for (NpcRecord& N : World.Npcs)
		{
			if (N.bHostileToPlayer && !N.bIncapacitated) { N.Pos = N.Home; }
		}

		// Die Welt laeuft weiter, waehrend der Spieler ausser Gefecht ist.
		AdvanceWorld(World, Result.TicksPassed);
		WorldDeliverMessages(World);
		World.Player.ProtectedUntilTick = World.Tick + WorldTicksProtectedAfterDefeat;
		return Result;
	}

	bool ReleasePlayer(WorldState& World, const std::string& RegionId)
	{
		if (World.Player.Status != EPlayerStatus::Gefangen) { return false; }
		// Platzhalter: nach der Freilassung ist die Feindseligkeit der Haeftlingsfraktion beendet.
		for (NpcRecord& N : World.Npcs)
		{
			if (N.FactionId == World.Player.CaptorFactionId && !N.bRivalOfPlayer) { N.bHostileToPlayer = false; }
		}
		World.Player.Status = EPlayerStatus::Frei;
		World.Player.CaptorFactionId.clear();
		if (const RegionState* R = World.FindRegion(RegionId)) { World.Player.Pos = R->Anchor; }
		MovePlayer(World, RegionId);
		return true;
	}

	bool StartSkirmish(WorldState& World, const std::string& RegionId, const std::vector<SquadState>& Squads)
	{
		if (!World.Battle.SkirmishId.empty() || World.Player.Status != EPlayerStatus::Frei || Squads.empty()) { return false; }
		World.Battle = Skirmish();
		World.Battle.SkirmishId = WorldNextId(World, "gefecht");
		World.Battle.RegionId = RegionId;
		World.Battle.Squads = Squads;
		return true;
	}

	bool StartSkirmishFromNpcs(WorldState& World, const std::string& RegionId, const std::string& PlayerSquadId,
		const std::string& EnemySquadId)
	{
		auto Build = [&World](const std::string& SquadId, bool bPlayer, SquadState& Out)
		{
			Out = SquadState();
			Out.SquadId = SquadId;
			Out.bPlayerCommand = bPlayer;
			for (const NpcRecord& N : World.Npcs)
			{
				if (N.SquadId != SquadId || N.bIncapacitated) { continue; }
				if (Out.Members == 0) { Out.FactionId = N.FactionId; Out.EntityId = N.EntityId; }
				++Out.Members;
			}
			return Out.Members > 0;
		};
		SquadState Own;
		SquadState Foe;
		if (!Build(PlayerSquadId, true, Own) || !Build(EnemySquadId, false, Foe)) { return false; }
		Foe.Order = ESquadOrder::Angreifen;
		Foe.TargetSquadId = PlayerSquadId;
		return StartSkirmish(World, RegionId, {Own, Foe});
	}

	bool OpenTacticalView(WorldState& World)
	{
		if (World.Battle.SkirmishId.empty() || World.Player.Status != EPlayerStatus::Frei) { return false; }
		World.Battle.bTacticalViewOpen = true;
		return true;
	}

	bool CloseTacticalView(WorldState& World)
	{
		if (!World.Battle.bTacticalViewOpen) { return false; }
		World.Battle.bTacticalViewOpen = false;
		return true;
	}

	bool IssueOrder(WorldState& World, const std::string& SquadId, ESquadOrder Order, const std::string& TargetSquadId)
	{
		if (!World.Battle.bTacticalViewOpen) { return false; }
		SquadState* Squad = World.Battle.FindSquad(SquadId);
		if (Squad == nullptr || !Squad->bPlayerCommand || !WorldSquadActive(*Squad)) { return false; }
		if (Order == ESquadOrder::Angreifen)
		{
			const SquadState* Target = World.Battle.FindSquad(TargetSquadId);
			if (Target == nullptr || Target->bPlayerCommand || !WorldSquadActive(*Target)) { return false; }
		}
		Squad->Order = Order;
		Squad->TargetSquadId = Order == ESquadOrder::Angreifen ? TargetSquadId : std::string();
		if (Order == ESquadOrder::Rueckzug) { Squad->bWithdrawn = true; EvaluateSkirmish(World); }
		return true;
	}

	bool PlayerStrike(WorldState& World, const std::string& TargetSquadId)
	{
		if (World.Battle.SkirmishId.empty() || World.Battle.bTacticalViewOpen || World.Player.Status != EPlayerStatus::Frei) { return false; }
		SquadState* Target = World.Battle.FindSquad(TargetSquadId);
		if (Target == nullptr || Target->bPlayerCommand || !WorldSquadActive(*Target)) { return false; }
		--Target->Members;
		return true;
	}

	bool EvaluateSkirmish(WorldState& World)
	{
		Skirmish& B = World.Battle;
		if (B.SkirmishId.empty()) { return false; }
		bool bPlayerSide = false;
		bool bOtherSide = false;
		for (const SquadState& S : B.Squads)
		{
			if (!WorldSquadActive(S)) { continue; }
			(S.bPlayerCommand ? bPlayerSide : bOtherSide) = true;
		}
		if (bPlayerSide && bOtherSide) { return true; }

		WorldEvent Event;
		Event.EventId = WorldNextId(World, "evt");
		Event.Tick = World.Tick;
		Event.RegionId = B.RegionId;
		Event.Type = bPlayerSide ? "GEFECHT_GEWONNEN" : "GEFECHT_BEENDET";
		Event.Source = "LOKAL";
		World.EventLog.push_back(Event);
		// Selbst erlebt: der Spieler war dabei, daher direkt bekannt.
		World.Journal.push_back(JournalEntry{Event.EventId, World.Tick, "BEOBACHTUNG", ""});
		B = Skirmish();
		return false;
	}

	bool StepSkirmish(WorldState& World)
	{
		Skirmish& B = World.Battle;
		if (B.SkirmishId.empty()) { return false; }

		// Verluste erst sammeln, dann anwenden (gleichzeitige Aufloesung, reihenfolgeunabhaengig).
		std::map<std::string, int> Losses;
		for (SquadState& S : B.Squads)
		{
			if (!WorldSquadActive(S)) { continue; }
			if (S.Order == ESquadOrder::Rueckzug) { S.bWithdrawn = true; continue; }
			if (S.Order != ESquadOrder::Angreifen) { continue; }
			const SquadState* Target = B.FindSquad(S.TargetSquadId);
			if (Target != nullptr && WorldSquadActive(*Target)) { ++Losses[Target->SquadId]; }
		}
		for (const auto& L : Losses)
		{
			SquadState* T = B.FindSquad(L.first);
			T->Members = T->Members > L.second ? T->Members - L.second : 0;
		}
		return EvaluateSkirmish(World);
	}

	void AdvanceWorld(WorldState& World, int64_t Ticks)
	{
		for (int64_t Step = 0; Step < Ticks; ++Step)
		{
			++World.Tick;

			// Erholung kampfunfaehiger NPCs (nicht waehrend ihr Trupp in einem Gefecht steht).
			for (NpcRecord& N : World.Npcs)
			{
				if (!N.bIncapacitated || World.Tick < N.RecoverAtTick) { continue; }
				if (!N.SquadId.empty() && World.Battle.FindSquad(N.SquadId) != nullptr) { continue; }
				N.bIncapacitated = false;
			}

			for (RegionState& Region : World.Regions)
			{
				// Lokale Region wird von sichtbaren Actors simuliert, nicht von der Fernsimulation.
				if (Region.RegionId == World.Player.RegionId || Region.PressureFactionId.empty() ||
					Region.PressureFactionId == Region.ControllerFactionId)
				{
					continue;
				}
				Region.Control -= Region.PressurePerTick;
				if (Region.Control > 0) { continue; }

				WorldEvent Event;
				Event.EventId = WorldNextId(World, "evt");
				Event.Tick = World.Tick;
				Event.RegionId = Region.RegionId;
				Event.Type = "KONTROLLWECHSEL";
				Event.FromFactionId = Region.ControllerFactionId;
				Event.ToFactionId = Region.PressureFactionId;
				Event.Source = "FERNSIMULATION";
				World.EventLog.push_back(Event);

				Region.ControllerFactionId = Region.PressureFactionId;
				Region.PressureFactionId.clear();
				Region.Control = WorldControlAfterTakeover;

				if (!Region.NewsDestinationRegionId.empty())
				{
					PendingMessage Msg;
					Msg.MessageId = WorldNextId(World, "msg");
					Msg.EventId = Event.EventId;
					Msg.Channel = "BOTE";
					Msg.DestinationRegionId = Region.NewsDestinationRegionId;
					Msg.ArrivalTick = World.Tick + Region.MessengerTravelTicks;
					World.Messages.push_back(Msg);
				}
			}
			WorldDeliverMessages(World);
		}
	}

	std::string DescribeJournalEntry(const WorldState& World, const Registry& Reg, const JournalEntry& Entry)
	{
		const WorldEvent* E = World.FindEvent(Entry.EventId);
		if (E == nullptr) { return "Unbekannter Eintrag"; }
		const RegionState* R = World.FindRegion(E->RegionId);
		const std::string Where = R != nullptr && !R->Label.empty() ? R->Label : E->RegionId;
		const std::string How = Entry.Channel == "BOTE" ? "Bote" : (Entry.Channel == "BEOBACHTUNG" ? "selbst erlebt" : Entry.Channel);
		std::string Text = "[Tick " + std::to_string(E->Tick) + ", " + How + "] " + Where + ": ";
		if (E->Type == "KONTROLLWECHSEL")
		{
			Text += "Die Kontrolle wechselt von " + WorldFactionName(Reg, E->FromFactionId) + " zu " + WorldFactionName(Reg, E->ToFactionId) + ".";
		}
		else if (E->Type == "GEFECHT_GEWONNEN") { Text += "Gefecht gewonnen."; }
		else if (E->Type == "GEFECHT_BEENDET") { Text += "Gefecht ohne Sieg beendet."; }
		else { Text += E->Type; }
		return Text;
	}

	std::string SaveWorld(const WorldState& World)
	{
		std::string Out = WorldLine({"SDVSAVE", std::to_string(SaveFormatVersion)});
		Out += WorldLine({"TICK", std::to_string(World.Tick)});
		Out += WorldLine({"SEQ", std::to_string(World.NextSequence)});
		{
			const PlayerState& P = World.Player;
			std::vector<std::string> F = {"PLAYER", P.RegionId, std::to_string(P.Health), P.Perspective == EPerspective::FirstPerson ? "FP" : "TP",
				P.Status == EPlayerStatus::Gefangen ? "GEFANGEN" : "FREI", P.CaptorFactionId, WorldB(P.bWounded)};
			WorldPushVec(F, P.Pos);
			F.push_back(std::to_string(P.ProtectedUntilTick));
			Out += WorldLine(F);
		}
		for (const std::string& Item : World.Player.Inventory) { Out += WorldLine({"INV", Item}); }
		for (const auto& Quest : World.Player.Quests) { Out += WorldLine({"QUEST", Quest.first, Quest.second}); }
		for (const NpcRecord& N : World.Npcs)
		{
			std::vector<std::string> F = {"NPC", N.NpcId, N.EntityId, N.FactionId, N.RegionId, std::to_string(N.RelationshipToPlayer),
				WorldB(N.bRivalOfPlayer), N.SquadId, WorldB(N.bHostileToPlayer), WorldB(N.bIncapacitated), std::to_string(N.RecoverAtTick)};
			WorldPushVec(F, N.Pos);
			WorldPushVec(F, N.Home);
			Out += WorldLine(F);
			for (const MemoryEntry& M : N.Memories)
			{
				Out += WorldLine({"MEM", N.NpcId, std::to_string(M.Tick), M.Kind, M.OtherId, std::to_string(M.RelationshipDelta)});
			}
		}
		for (const RegionState& R : World.Regions)
		{
			std::vector<std::string> F = {"REGION", R.RegionId, R.ControllerFactionId, std::to_string(R.Control), R.PressureFactionId,
				std::to_string(R.PressurePerTick), R.NewsDestinationRegionId, std::to_string(R.MessengerTravelTicks), R.Label};
			WorldPushVec(F, R.Anchor);
			F.push_back(WorldB(R.bHasHolding));
			WorldPushVec(F, R.Holding);
			Out += WorldLine(F);
		}
		for (const WorldEvent& E : World.EventLog)
		{
			Out += WorldLine({"EVENT", E.EventId, std::to_string(E.Tick), E.RegionId, E.Type, E.FromFactionId, E.ToFactionId, E.Source});
		}
		for (const PendingMessage& M : World.Messages)
		{
			Out += WorldLine({"MSG", M.MessageId, M.EventId, M.Channel, M.DestinationRegionId, std::to_string(M.ArrivalTick)});
		}
		for (const JournalEntry& J : World.Journal)
		{
			Out += WorldLine({"JOURNAL", J.EventId, std::to_string(J.LearnedTick), J.Channel, J.MessageId});
		}
		if (!World.Battle.SkirmishId.empty())
		{
			const Skirmish& B = World.Battle;
			Out += WorldLine({"SKIRMISH", B.SkirmishId, B.RegionId, WorldB(B.bTacticalViewOpen)});
			for (const SquadState& S : B.Squads)
			{
				Out += WorldLine({"SQUAD", S.SquadId, S.FactionId, S.EntityId, std::to_string(S.Members), WorldB(S.bPlayerCommand),
					ToString(S.Order), S.TargetSquadId, WorldB(S.bWithdrawn)});
			}
		}
		Out += WorldLine({"END"});
		return Out;
	}

	bool LoadWorld(const std::string& Text, WorldState& OutWorld, std::string& OutError)
	{
		WorldState W;
		int Version = 0;
		bool bHeader = false;
		bool bEnd = false;
		size_t LineNo = 0;
		size_t Pos = 0;

		auto Fail = [&](const std::string& Msg) { OutError = "Savegame Zeile " + std::to_string(LineNo) + ": " + Msg; return false; };

		while (Pos < Text.size())
		{
			const size_t Nl = Text.find('\n', Pos);
			const std::string Raw = Text.substr(Pos, Nl == std::string::npos ? std::string::npos : Nl - Pos);
			Pos = Nl == std::string::npos ? Text.size() : Nl + 1;
			++LineNo;
			if (Raw.empty()) { continue; }
			if (bEnd) { return Fail("Daten nach END"); }

			std::vector<std::string> F;
			size_t Start = 0;
			while (true)
			{
				const size_t Tab = Raw.find('\t', Start);
				std::string Field;
				if (!WorldUnescape(Raw.substr(Start, Tab == std::string::npos ? std::string::npos : Tab - Start), Field))
				{
					return Fail("ungueltige Escape-Sequenz");
				}
				F.push_back(Field);
				if (Tab == std::string::npos) { break; }
				Start = Tab + 1;
			}

			const std::string& Kind = F[0];
			auto Need = [&](size_t N) { return F.size() == N; };

			if (!bHeader)
			{
				if (Kind != "SDVSAVE" || !Need(2) || !WorldToInt32(F[1], Version)) { return Fail("kein SDV-Savegame"); }
				// Aeltere Versionen werden migriert: fehlende Felder erhalten Standardwerte.
				if (Version < 1 || Version > SaveFormatVersion) { return Fail("nicht unterstuetzte Savegame-Version " + F[1]); }
				bHeader = true;
				continue;
			}

			if (Kind == "TICK")
			{
				if (!Need(2) || !WorldToInt(F[1], W.Tick)) { return Fail("TICK"); }
			}
			else if (Kind == "SEQ")
			{
				int64_t Seq = 0;
				if (!Need(2) || !WorldToInt(F[1], Seq) || Seq < 1) { return Fail("SEQ"); }
				W.NextSequence = static_cast<uint64_t>(Seq);
			}
			else if (Kind == "PLAYER")
			{
				const size_t Expected = Version == 1 ? 4 : (Version == 2 ? 7 : (Version == 3 ? 10 : 11));
				if (!Need(Expected) || !WorldToInt32(F[2], W.Player.Health) || (F[3] != "FP" && F[3] != "TP")) { return Fail("PLAYER"); }
				W.Player.RegionId = F[1];
				W.Player.Perspective = F[3] == "FP" ? EPerspective::FirstPerson : EPerspective::ThirdPerson;
				if (Version >= 2)
				{
					if ((F[4] != "FREI" && F[4] != "GEFANGEN") || !WorldToBool(F[6], W.Player.bWounded)) { return Fail("PLAYER"); }
					W.Player.Status = F[4] == "GEFANGEN" ? EPlayerStatus::Gefangen : EPlayerStatus::Frei;
					W.Player.CaptorFactionId = F[5];
					if ((W.Player.Status == EPlayerStatus::Gefangen) == W.Player.CaptorFactionId.empty()) { return Fail("PLAYER: Gefangenschaft inkonsistent"); }
				}
				if (Version >= 3 && !WorldReadVec(F, 7, W.Player.Pos)) { return Fail("PLAYER: Position"); }
				if (Version >= 4 && !WorldToInt(F[10], W.Player.ProtectedUntilTick)) { return Fail("PLAYER: Schonfrist"); }
			}
			else if (Kind == "INV")
			{
				if (!Need(2)) { return Fail("INV"); }
				W.Player.Inventory.push_back(F[1]);
			}
			else if (Kind == "QUEST")
			{
				if (!Need(3)) { return Fail("QUEST"); }
				W.Player.Quests[F[1]] = F[2];
			}
			else if (Kind == "NPC")
			{
				NpcRecord N;
				if (!Need(Version >= 4 ? 17 : (Version == 3 ? 14 : 7)) || !WorldToInt32(F[5], N.RelationshipToPlayer) || !WorldToBool(F[6], N.bRivalOfPlayer)) { return Fail("NPC"); }
				N.NpcId = F[1]; N.EntityId = F[2]; N.FactionId = F[3]; N.RegionId = F[4];
				if (Version >= 3)
				{
					N.SquadId = F[7];
					if (!WorldToBool(F[8], N.bHostileToPlayer) || !WorldToBool(F[9], N.bIncapacitated) || !WorldToInt(F[10], N.RecoverAtTick) ||
						!WorldReadVec(F, 11, N.Pos))
					{
						return Fail("NPC");
					}
					N.Home = N.Pos; // Migration v3: Ausgangspunkt = gespeicherte Position
					if (Version >= 4 && !WorldReadVec(F, 14, N.Home)) { return Fail("NPC: Ausgangspunkt"); }
				}
				if (W.FindNpc(N.NpcId) != nullptr) { return Fail("doppelte NPC-ID " + N.NpcId); }
				W.Npcs.push_back(N);
			}
			else if (Kind == "MEM")
			{
				MemoryEntry M;
				if (!Need(6) || !WorldToInt(F[2], M.Tick) || !WorldToInt32(F[5], M.RelationshipDelta)) { return Fail("MEM"); }
				M.Kind = F[3]; M.OtherId = F[4];
				NpcRecord* N = W.FindNpc(F[1]);
				if (N == nullptr) { return Fail("MEM verweist auf unbekannten NPC " + F[1]); }
				N->Memories.push_back(M);
			}
			else if (Kind == "REGION")
			{
				RegionState R;
				if (!Need(Version >= 3 ? 16 : 8) || !WorldToInt32(F[3], R.Control) || !WorldToInt32(F[5], R.PressurePerTick) ||
					!WorldToInt32(F[7], R.MessengerTravelTicks)) { return Fail("REGION"); }
				R.RegionId = F[1]; R.ControllerFactionId = F[2]; R.PressureFactionId = F[4]; R.NewsDestinationRegionId = F[6];
				if (Version >= 3)
				{
					R.Label = F[8];
					if (!WorldReadVec(F, 9, R.Anchor) || !WorldToBool(F[12], R.bHasHolding) || !WorldReadVec(F, 13, R.Holding)) { return Fail("REGION"); }
				}
				W.Regions.push_back(R);
			}
			else if (Kind == "EVENT")
			{
				WorldEvent E;
				if (!Need(8) || !WorldToInt(F[2], E.Tick)) { return Fail("EVENT"); }
				E.EventId = F[1]; E.RegionId = F[3]; E.Type = F[4]; E.FromFactionId = F[5]; E.ToFactionId = F[6]; E.Source = F[7];
				W.EventLog.push_back(E);
			}
			else if (Kind == "MSG")
			{
				PendingMessage M;
				if (!Need(6) || !WorldToInt(F[5], M.ArrivalTick)) { return Fail("MSG"); }
				M.MessageId = F[1]; M.EventId = F[2]; M.Channel = F[3]; M.DestinationRegionId = F[4];
				if (W.FindEvent(M.EventId) == nullptr) { return Fail("MSG verweist auf unbekanntes Ereignis " + M.EventId); }
				W.Messages.push_back(M);
			}
			else if (Kind == "JOURNAL")
			{
				JournalEntry J;
				if (!Need(5) || !WorldToInt(F[2], J.LearnedTick)) { return Fail("JOURNAL"); }
				J.EventId = F[1]; J.Channel = F[3]; J.MessageId = F[4];
				if (W.FindEvent(J.EventId) == nullptr) { return Fail("JOURNAL verweist auf unbekanntes Ereignis " + J.EventId); }
				W.Journal.push_back(J);
			}
			else if (Kind == "SKIRMISH" && Version >= 2)
			{
				if (!Need(4) || !W.Battle.SkirmishId.empty() || !WorldToBool(F[3], W.Battle.bTacticalViewOpen)) { return Fail("SKIRMISH"); }
				W.Battle.SkirmishId = F[1];
				W.Battle.RegionId = F[2];
			}
			else if (Kind == "SQUAD" && Version >= 2)
			{
				SquadState S;
				if (!Need(9) || W.Battle.SkirmishId.empty() || !WorldToInt32(F[4], S.Members) || S.Members < 0 ||
					!WorldToBool(F[5], S.bPlayerCommand) || !WorldParseOrder(F[6], S.Order) || !WorldToBool(F[8], S.bWithdrawn))
				{
					return Fail("SQUAD");
				}
				S.SquadId = F[1]; S.FactionId = F[2]; S.EntityId = F[3]; S.TargetSquadId = F[7];
				if (W.Battle.FindSquad(S.SquadId) != nullptr) { return Fail("doppelte Trupp-ID " + S.SquadId); }
				W.Battle.Squads.push_back(S);
			}
			else if (Kind == "END")
			{
				if (!Need(1)) { return Fail("END"); }
				bEnd = true;
			}
			else
			{
				return Fail("unbekannter Datensatz " + Kind);
			}
		}

		if (!bHeader) { OutError = "Savegame leer"; return false; }
		if (!bEnd) { OutError = "Savegame unvollstaendig (END fehlt)"; return false; }
		OutWorld = W;
		return true;
	}

	bool ValidateWorldAgainstRegistry(const WorldState& World, const Registry& Reg, std::vector<std::string>& OutErrors)
	{
		const size_t Before = OutErrors.size();
		auto CheckFaction = [&](const std::string& Id, const std::string& Ctx)
		{
			const FactionDef* F = Reg.FindFaction(Id);
			if (F == nullptr || F->Type != EFactionType::Fraktion) { OutErrors.push_back(Ctx + ": keine Canon-Fraktion: '" + Id + "'"); }
		};
		for (const NpcRecord& N : World.Npcs)
		{
			if (Reg.FindEntity(N.EntityId) == nullptr) { OutErrors.push_back(N.NpcId + ": unbekannte Registerposition " + N.EntityId); }
			// NPCs duerfen auch zu "Fraktionslose" (g20) gehoeren; Gebiete nur Canon-Fraktionen.
			if (Reg.FindFaction(N.FactionId) == nullptr) { OutErrors.push_back(N.NpcId + ": unbekannte Fraktion/Gruppe '" + N.FactionId + "'"); }
		}
		for (const SquadState& S : World.Battle.Squads)
		{
			if (Reg.FindEntity(S.EntityId) == nullptr) { OutErrors.push_back(S.SquadId + ": unbekannte Registerposition " + S.EntityId); }
			if (Reg.FindFaction(S.FactionId) == nullptr) { OutErrors.push_back(S.SquadId + ": unbekannte Fraktion/Gruppe '" + S.FactionId + "'"); }
		}
		if (World.Player.Status == EPlayerStatus::Gefangen) { CheckFaction(World.Player.CaptorFactionId, "Gefangenschaft"); }
		for (const RegionState& R : World.Regions)
		{
			CheckFaction(R.ControllerFactionId, R.RegionId);
			if (!R.PressureFactionId.empty()) { CheckFaction(R.PressureFactionId, R.RegionId); }
		}
		return OutErrors.size() == Before;
	}
}
