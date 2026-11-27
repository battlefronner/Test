#pragma once

#include "Sdv/SdvApi.h"

// Persistenter Weltzustand fuer den Vertical Slice.
// ALLE Zahlenwerte (Beziehungsaenderungen, Kontrollwerte, Botenlaufzeiten, Schaden,
// Erholungszeiten, Heilwerte) sind technische PLATZHALTER und KEIN Canon.
// Formeln und Regeldetails sind laut Canon-Bibel 13.2 offen.

#include "Sdv/SdvRegistry.h"

#include <cstdint>
#include <map>
#include <string>
#include <vector>

namespace sdv
{
	struct Vec3
	{
		double X = 0.0;
		double Y = 0.0;
		double Z = 0.0;
		bool operator==(const Vec3&) const = default;
	};

	enum class EPerspective
	{
		FirstPerson,
		ThirdPerson
	};

	struct MemoryEntry
	{
		int64_t Tick = 0;
		std::string Kind;      // z. B. "BESIEGT_VON_SPIELER"
		std::string OtherId;   // beteiligte ID (Spieler oder NPC)
		int RelationshipDelta = 0;
		bool operator==(const MemoryEntry&) const = default;
	};

	// Individueller NPC. Gewoehnliche NPCs tragen eine Rollenbezeichnung (EntityId) und eine
	// Instanz-ID; Eigennamen werden NICHT erfunden.
	struct NpcRecord
	{
		std::string NpcId;      // stabil, z. B. "npc.f01.stadtwache.0001"
		std::string EntityId;   // Registerposition
		std::string FactionId;
		std::string RegionId;
		int RelationshipToPlayer = 0;
		bool bRivalOfPlayer = false;
		std::vector<MemoryEntry> Memories;
		std::string SquadId;          // leer = kein Trupp
		bool bHostileToPlayer = false;
		bool bIncapacitated = false;  // kampfunfaehig (nicht tot)
		int64_t RecoverAtTick = 0;
		Vec3 Pos;
		Vec3 Home;                    // Ausgangspunkt (Rueckkehr nach Verfolgung)
		bool operator==(const NpcRecord&) const = default;
	};

	// Abstrakte Region (Prototyp-IDs, keine Canon-Orte).
	struct RegionState
	{
		std::string RegionId;
		std::string ControllerFactionId;
		int Control = 100;                // 0..100, Platzhalter
		std::string PressureFactionId;    // wer die Kontrolle bedraengt (leer = niemand)
		int PressurePerTick = 0;          // Platzhalter
		std::string NewsDestinationRegionId; // wohin ein Bote die Nachricht traegt
		int MessengerTravelTicks = 0;     // Platzhalter
		std::string Label;                // Anzeigename (Prototyp)
		Vec3 Anchor;                      // Sammel-/Rueckkehrpunkt
		bool bHasHolding = false;         // Gewahrsam vorhanden
		Vec3 Holding;
		bool operator==(const RegionState&) const = default;
	};

	struct WorldEvent
	{
		std::string EventId;
		int64_t Tick = 0;
		std::string RegionId;
		std::string Type;          // "KONTROLLWECHSEL", "GEFECHT_GEWONNEN", "GEFECHT_BEENDET"
		std::string FromFactionId;
		std::string ToFactionId;
		std::string Source;        // "FERNSIMULATION" | "LOKAL"
		bool operator==(const WorldEvent&) const = default;
	};

	// Information unterwegs: erst bei Ankunft UND Anwesenheit des Spielers wird sie bekannt.
	struct PendingMessage
	{
		std::string MessageId;
		std::string EventId;
		std::string Channel;       // "BOTE"
		std::string DestinationRegionId;
		int64_t ArrivalTick = 0;
		bool operator==(const PendingMessage&) const = default;
	};

	struct JournalEntry
	{
		std::string EventId;
		int64_t LearnedTick = 0;
		std::string Channel;       // "BOTE" | "BEOBACHTUNG"
		std::string MessageId;
		bool operator==(const JournalEntry&) const = default;
	};

	// Canon (Frage 8 / Par. 5.2): situationsabhaengige Niederlage, kein Game Over.
	// Konkrete Regeln (Wiedereinstieg, Zeitverlust, Verluste) sind laut Canon OFFEN -
	// die Aufloesung ist ein austauschbarer technischer Platzhalter.
	enum class EPlayerStatus
	{
		Frei,
		Gefangen
	};

	enum class EDefeatOutcome
	{
		Gerettet,   // Verbuendete in der Naehe bringen den Spieler fort
		Gefangen,   // Sieger nimmt Gefangene
		Verletzt    // Spieler schleppt sich verwundet zum Sammelpunkt der Region
	};

	struct PlayerState
	{
		std::string RegionId;
		int Health = 100;                         // Platzhalterskala 0..100
		EPerspective Perspective = EPerspective::ThirdPerson;
		EPlayerStatus Status = EPlayerStatus::Frei;
		std::string CaptorFactionId;              // nur bei Gefangen
		bool bWounded = false;                    // Verwundung wirkt ueber den Kampf hinaus
		std::vector<std::string> Inventory;       // Item-IDs (Prototyp)
		std::map<std::string, std::string> Quests; // QuestId -> Status (Prototyp)
		Vec3 Pos;
		int64_t ProtectedUntilTick = 0;           // Schonfrist nach einer Niederlage (Platzhalter)
		bool operator==(const PlayerState&) const = default;
	};

	// --- Kleines Gefecht mit optionaler taktischer Uebersicht (Canon Par. 6, v12.2) ---------
	// Befehlsarten, Verlustmodell und Zahlen sind technische PLATZHALTER.
	enum class ESquadOrder
	{
		Halten,
		Folgen,      // folgt dem Spieler
		Angreifen,   // greift TargetSquadId an
		Rueckzug     // verlaesst das Gefecht
	};

	SDV_API const char* ToString(ESquadOrder Order);

	struct SquadState
	{
		std::string SquadId;
		std::string FactionId;
		std::string EntityId;        // Registerposition der Truppe
		int Members = 0;             // einsatzfaehige Mitglieder
		bool bPlayerCommand = false; // nur diese Trupps nehmen Befehle des Spielers an
		ESquadOrder Order = ESquadOrder::Halten;
		std::string TargetSquadId;
		bool bWithdrawn = false;
		bool operator==(const SquadState&) const = default;
	};

	struct Skirmish
	{
		std::string SkirmishId;    // leer = kein Gefecht aktiv
		std::string RegionId;
		bool bTacticalViewOpen = false;
		std::vector<SquadState> Squads;
		bool operator==(const Skirmish&) const = default;

		SDV_API SquadState* FindSquad(const std::string& SquadId);
		SDV_API const SquadState* FindSquad(const std::string& SquadId) const;
	};

	struct WorldState
	{
		int64_t Tick = 0;
		uint64_t NextSequence = 1;
		PlayerState Player;
		std::vector<NpcRecord> Npcs;
		std::vector<RegionState> Regions;
		std::vector<WorldEvent> EventLog;
		std::vector<PendingMessage> Messages;
		std::vector<JournalEntry> Journal;
		Skirmish Battle;
		bool operator==(const WorldState&) const = default;

		SDV_API NpcRecord* FindNpc(const std::string& NpcId);
		SDV_API const NpcRecord* FindNpc(const std::string& NpcId) const;
		SDV_API RegionState* FindRegion(const std::string& RegionId);
		SDV_API const RegionState* FindRegion(const std::string& RegionId) const;
		SDV_API const WorldEvent* FindEvent(const std::string& EventId) const;
	};

	// v2: Spielerstatus und Gefecht. v3: Positionen, Trupps, Feindseligkeit, Kampfunfaehigkeit,
	// Regions-Anzeige. Aeltere Versionen werden migriert.
	// v4: NPC-Ausgangspunkt, Schonfrist des Spielers.
	constexpr int SaveFormatVersion = 4;

	// Prototyp-Belegung des Vertical Slice (Regionen proto.*, Registerpositionen als NPCs).
	// Positionen in Unreal-Einheiten (cm). Alles technische Testdaten, keine Canon-Orte.
	SDV_API WorldState CreateSliceWorld();

	// --- Spielerbezogene Grundlagen -----------------------------------------------------
	// Perspektivwechsel aendert ausschliesslich die Perspektive.
	SDV_API void TogglePerspective(WorldState& World);
	// Gebietswechsel des Spielers; liefert dabei eingetroffene Informationen aus.
	SDV_API void MovePlayer(WorldState& World, const std::string& RegionId);
	// Verbraucht ein Item. Bisher nur "item.proto.verband" (Heilung, Platzhalter).
	SDV_API bool UseItem(WorldState& World, const std::string& ItemId);

	// --- Begegnungen ------------------------------------------------------------------
	enum class EEncounterOutcome
	{
		SpielerSiegt,
		SpielerUnterliegt,
		Verschont
	};
	// Schreibt Erinnerung + Beziehungsaenderung in den NPC. Gibt false bei unbekanntem NPC.
	SDV_API bool RecordEncounter(WorldState& World, const std::string& NpcId, EEncounterOutcome Outcome);
	// Spieler greift einen NPC an: dieser und anwesende Angehoerige seiner Fraktion
	// in derselben Region werden feindselig (vereinfachte Zeugenschaft, Platzhalter).
	SDV_API bool ReportPlayerAggression(WorldState& World, const std::string& NpcId);
	// NPC ist kampfunfaehig. Mit bByPlayer wird die Begegnung erinnert (Rivalitaet).
	// Laufende Gefechte werden aktualisiert und ggf. beendet.
	SDV_API bool ReportNpcIncapacitated(WorldState& World, const std::string& NpcId, bool bByPlayer);

	// --- Niederlage ("Wasted"-artig, kein Game Over) ----------------------------------
	struct DefeatContext
	{
		std::string VictorNpcId;        // optional: NPC, der den Spieler besiegt hat
		std::string VictorFactionId;
		bool bVictorTakesPrisoners = false;
		std::string AllyFactionId;      // leer = keine Verbuendeten in der Naehe
		std::string SafeRegionId;       // wohin Retter den Spieler bringen
	};

	struct DefeatResult
	{
		EDefeatOutcome Outcome = EDefeatOutcome::Verletzt;
		int64_t TicksPassed = 0;
		bool bHappened = false;
	};

	// Schaden am Spieler. Bei 0 Lebenspunkten wird ResolvePlayerDefeat ausgefuehrt.
	SDV_API DefeatResult ApplyPlayerDamage(WorldState& World, int Amount, const DefeatContext& Context);
	// Ueberfuehrt eine Niederlage in einen gueltigen Fortsetzungszustand. Die Welt laeuft
	// waehrenddessen weiter (AdvanceWorld). Inventar bleibt unveraendert (Verlustregeln offen).
	SDV_API DefeatResult ResolvePlayerDefeat(WorldState& World, const DefeatContext& Context);
	// Beendet eine Gefangenschaft (Flucht, Befreiung, Austausch - Ausloeser offen).
	SDV_API bool ReleasePlayer(WorldState& World, const std::string& RegionId);

	// --- Gefecht / taktische Uebersicht -----------------------------------------------
	SDV_API bool StartSkirmish(WorldState& World, const std::string& RegionId, const std::vector<SquadState>& Squads);
	// Baut die Trupps aus den NPCs mit passender SquadId (einsatzfaehige Mitglieder).
	SDV_API bool StartSkirmishFromNpcs(WorldState& World, const std::string& RegionId, const std::string& PlayerSquadId,
		const std::string& EnemySquadId);
	SDV_API bool OpenTacticalView(WorldState& World);
	SDV_API bool CloseTacticalView(WorldState& World);
	// Nur bei geoeffneter Uebersicht und nur fuer Trupps unter Spielerbefehl.
	SDV_API bool IssueOrder(WorldState& World, const std::string& SquadId, ESquadOrder Order, const std::string& TargetSquadId = "");
	// Persoenlicher Kampf (abstrakt): der Spieler schaltet selbst Gegner aus (nur bei geschlossener Uebersicht).
	SDV_API bool PlayerStrike(WorldState& World, const std::string& TargetSquadId);
	// Abstrakter Gefechtsschritt nach Befehlen. Gibt true zurueck, solange das Gefecht laeuft.
	SDV_API bool StepSkirmish(WorldState& World);
	// Prueft, ob eine Seite keine einsatzfaehigen Trupps mehr hat, und beendet ggf. das Gefecht.
	SDV_API bool EvaluateSkirmish(WorldState& World);

	// --- Simulation -------------------------------------------------------------------
	// Simuliert alle Regionen, in denen sich der Spieler NICHT befindet (Fern-LOD),
	// laesst kampfunfaehige NPCs sich erholen und stellt eingetroffene Nachrichten zu.
	SDV_API void AdvanceWorld(WorldState& World, int64_t Ticks);

	// Lesbarer Journaltext; Fraktionsnamen aus dem Canon-Register.
	SDV_API std::string DescribeJournalEntry(const WorldState& World, const Registry& Reg, const JournalEntry& Entry);

	// --- Persistenz -------------------------------------------------------------------
	SDV_API std::string SaveWorld(const WorldState& World);
	SDV_API bool LoadWorld(const std::string& Text, WorldState& OutWorld, std::string& OutError);

	// Prueft, dass alle referenzierten Entity-/Fraktions-IDs im Register existieren.
	SDV_API bool ValidateWorldAgainstRegistry(const WorldState& World, const Registry& Reg, std::vector<std::string>& OutErrors);
}
