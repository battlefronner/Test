#include "Sdv/SdvWorld.h"

#include <cerrno>
#include <cstdlib>

namespace sdv
{
	namespace
	{
		// Platzhalter-Beziehungswerte (nicht Canon, werden spaeter datengetrieben).
		constexpr int WorldRelDefeatedByPlayer = -20;
		constexpr int WorldRelDefeatedPlayer = -5;
		constexpr int WorldRelSpared = 10;
		constexpr int WorldControlAfterTakeover = 50;
		constexpr int WorldHealthAfterDefeat = 20;
		constexpr int64_t WorldTicksRescued = 6;
		constexpr int64_t WorldTicksCaptured = 12;
		constexpr int64_t WorldTicksWounded = 8;

		const char* WorldOrderName(ESquadOrder Order)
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

		bool WorldParseOrder(const std::string& S, ESquadOrder& Out)
		{
			for (const ESquadOrder O : {ESquadOrder::Halten, ESquadOrder::Folgen, ESquadOrder::Angreifen, ESquadOrder::Rueckzug})
			{
				if (S == WorldOrderName(O)) { Out = O; return true; }
			}
			return false;
		}

		bool WorldSquadActive(const SquadState& S) { return !S.bWithdrawn && S.Members > 0; }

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

		std::string WorldB(bool V) { return V ? "1" : "0"; }
	}

	NpcRecord* WorldState::FindNpc(const std::string& NpcId)
	{
		for (NpcRecord& N : Npcs) { if (N.NpcId == NpcId) { return &N; } }
		return nullptr;
	}

	RegionState* WorldState::FindRegion(const std::string& RegionId)
	{
		for (RegionState& R : Regions) { if (R.RegionId == RegionId) { return &R; } }
		return nullptr;
	}

	const WorldEvent* WorldState::FindEvent(const std::string& EventId) const
	{
		for (const WorldEvent& E : EventLog) { if (E.EventId == EventId) { return &E; } }
		return nullptr;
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
			Npc->bRivalOfPlayer = true; // ueberlebende Besiegte werden zu Rivalen (Platzhalterregel)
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

	SquadState* Skirmish::FindSquad(const std::string& SquadId)
	{
		for (SquadState& S : Squads) { if (S.SquadId == SquadId) { return &S; } }
		return nullptr;
	}

	DefeatResult ResolvePlayerDefeat(WorldState& World, const DefeatContext& Context)
	{
		DefeatResult Result;
		if (!Context.VictorNpcId.empty())
		{
			RecordEncounter(World, Context.VictorNpcId, EEncounterOutcome::SpielerUnterliegt);
		}

		// Ein laufendes Gefecht endet fuer den Spieler; seine Trupps ziehen sich zurueck.
		for (SquadState& S : World.Battle.Squads) { if (S.bPlayerCommand) { S.bWithdrawn = true; } }
		World.Battle.bTacticalViewOpen = false;

		World.Player.Health = WorldHealthAfterDefeat;
		World.Player.bWounded = true;

		if (!Context.AllyFactionId.empty() && !Context.SafeRegionId.empty())
		{
			Result.Outcome = EDefeatOutcome::Gerettet;
			Result.TicksPassed = WorldTicksRescued;
			World.Player.RegionId = Context.SafeRegionId;
		}
		else if (Context.bVictorTakesPrisoners && !Context.VictorFactionId.empty())
		{
			Result.Outcome = EDefeatOutcome::Gefangen;
			Result.TicksPassed = WorldTicksCaptured;
			World.Player.Status = EPlayerStatus::Gefangen;
			World.Player.CaptorFactionId = Context.VictorFactionId;
		}
		else
		{
			Result.Outcome = EDefeatOutcome::Verletzt;
			Result.TicksPassed = WorldTicksWounded;
		}

		// Die Welt laeuft weiter, waehrend der Spieler ausser Gefecht ist.
		AdvanceWorld(World, Result.TicksPassed);
		return Result;
	}

	bool ReleasePlayer(WorldState& World, const std::string& RegionId)
	{
		if (World.Player.Status != EPlayerStatus::Gefangen) { return false; }
		World.Player.Status = EPlayerStatus::Frei;
		World.Player.CaptorFactionId.clear();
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

	void AdvanceWorld(WorldState& World, int64_t Ticks)
	{
		for (int64_t Step = 0; Step < Ticks; ++Step)
		{
			++World.Tick;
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

	std::string SaveWorld(const WorldState& World)
	{
		std::string Out = WorldLine({"SDVSAVE", std::to_string(SaveFormatVersion)});
		Out += WorldLine({"TICK", std::to_string(World.Tick)});
		Out += WorldLine({"SEQ", std::to_string(World.NextSequence)});
		Out += WorldLine({"PLAYER", World.Player.RegionId, std::to_string(World.Player.Health),
			World.Player.Perspective == EPerspective::FirstPerson ? "FP" : "TP",
			World.Player.Status == EPlayerStatus::Gefangen ? "GEFANGEN" : "FREI", World.Player.CaptorFactionId,
			WorldB(World.Player.bWounded)});
		for (const std::string& Item : World.Player.Inventory) { Out += WorldLine({"INV", Item}); }
		for (const auto& Quest : World.Player.Quests) { Out += WorldLine({"QUEST", Quest.first, Quest.second}); }
		for (const NpcRecord& N : World.Npcs)
		{
			Out += WorldLine({"NPC", N.NpcId, N.EntityId, N.FactionId, N.RegionId, std::to_string(N.RelationshipToPlayer), WorldB(N.bRivalOfPlayer)});
			for (const MemoryEntry& M : N.Memories)
			{
				Out += WorldLine({"MEM", N.NpcId, std::to_string(M.Tick), M.Kind, M.OtherId, std::to_string(M.RelationshipDelta)});
			}
		}
		for (const RegionState& R : World.Regions)
		{
			Out += WorldLine({"REGION", R.RegionId, R.ControllerFactionId, std::to_string(R.Control), R.PressureFactionId,
				std::to_string(R.PressurePerTick), R.NewsDestinationRegionId, std::to_string(R.MessengerTravelTicks)});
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
					WorldOrderName(S.Order), S.TargetSquadId, WorldB(S.bWithdrawn)});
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
				// v1 wird migriert: fehlende Felder erhalten Standardwerte (frei, unverwundet, kein Gefecht).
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
				const size_t Expected = Version == 1 ? 4 : 7;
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
				if (!Need(7) || !WorldToInt32(F[5], N.RelationshipToPlayer) || !WorldToBool(F[6], N.bRivalOfPlayer)) { return Fail("NPC"); }
				N.NpcId = F[1]; N.EntityId = F[2]; N.FactionId = F[3]; N.RegionId = F[4];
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
				if (!Need(8) || !WorldToInt32(F[3], R.Control) || !WorldToInt32(F[5], R.PressurePerTick) ||
					!WorldToInt32(F[7], R.MessengerTravelTicks)) { return Fail("REGION"); }
				R.RegionId = F[1]; R.ControllerFactionId = F[2]; R.PressureFactionId = F[4]; R.NewsDestinationRegionId = F[6];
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
