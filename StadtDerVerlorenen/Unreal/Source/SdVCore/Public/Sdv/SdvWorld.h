#pragma once

// Persistenter Weltzustand fuer den Vertical Slice.
// ALLE Zahlenwerte (Beziehungsaenderungen, Kontrollwerte, Botenlaufzeiten) sind
// technische PLATZHALTER und KEIN Canon. Formeln sind laut Canon-Bibel 13.2 offen.

#include "Sdv/SdvRegistry.h"

#include <cstdint>
#include <map>
#include <string>
#include <vector>

namespace sdv
{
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
		bool operator==(const RegionState&) const = default;
	};

	struct WorldEvent
	{
		std::string EventId;
		int64_t Tick = 0;
		std::string RegionId;
		std::string Type;          // "KONTROLLWECHSEL"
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
		std::string Channel;
		std::string MessageId;
		bool operator==(const JournalEntry&) const = default;
	};

	// Canon (Frage 8 / §5.2): situationsabhaengige Niederlage, kein Game Over.
	// Konkrete Regeln (Wiedereinstieg, Zeitverlust, Verluste) sind laut Canon OFFEN –
	// die Aufloesung unten ist ein austauschbarer technischer Platzhalter.
	enum class EPlayerStatus
	{
		Frei,
		Gefangen
	};

	enum class EDefeatOutcome
	{
		Gerettet,   // Verbuendete in der Naehe bringen den Spieler fort
		Gefangen,   // Sieger nimmt Gefangene
		Verletzt    // Spieler bleibt verwundet zurueck
	};

	struct PlayerState
	{
		std::string RegionId;
		int Health = 100;                         // Platzhalterskala
		EPerspective Perspective = EPerspective::ThirdPerson;
		EPlayerStatus Status = EPlayerStatus::Frei;
		std::string CaptorFactionId;              // nur bei Gefangen
		bool bWounded = false;                    // Verwundung wirkt ueber den Kampf hinaus
		std::vector<std::string> Inventory;       // Item-IDs (Prototyp)
		std::map<std::string, std::string> Quests; // QuestId -> Status (Prototyp)
		bool operator==(const PlayerState&) const = default;
	};

	// --- Kleines Gefecht mit optionaler taktischer Uebersicht (Canon §6, v12.2) ---------
	// Befehlsarten, Verlustmodell und Zahlen sind technische PLATZHALTER.
	enum class ESquadOrder
	{
		Halten,
		Folgen,      // folgt dem Spieler
		Angreifen,   // greift TargetSquadId an
		Rueckzug     // verlaesst das Gefecht
	};

	struct SquadState
	{
		std::string SquadId;
		std::string FactionId;
		std::string EntityId;      // Registerposition der Truppe
		int Members = 0;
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

		SquadState* FindSquad(const std::string& SquadId);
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

		NpcRecord* FindNpc(const std::string& NpcId);
		RegionState* FindRegion(const std::string& RegionId);
		const WorldEvent* FindEvent(const std::string& EventId) const;
	};

	// v2: Spielerstatus (Gefangenschaft, Verwundung) und Gefecht. v1 wird migriert.
	constexpr int SaveFormatVersion = 2;

	// --- Spielerbezogene Grundlagen -----------------------------------------------------
	// Perspektivwechsel aendert ausschliesslich die Perspektive.
	void TogglePerspective(WorldState& World);
	// Gebietswechsel des Spielers; liefert dabei eingetroffene Informationen aus.
	void MovePlayer(WorldState& World, const std::string& RegionId);

	// --- Begegnungen ------------------------------------------------------------------
	enum class EEncounterOutcome
	{
		SpielerSiegt,
		SpielerUnterliegt,
		Verschont
	};
	// Schreibt Erinnerung + Beziehungsaenderung in den NPC. Gibt false bei unbekanntem NPC.
	bool RecordEncounter(WorldState& World, const std::string& NpcId, EEncounterOutcome Outcome);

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
	};

	// Ueberfuehrt eine Niederlage in einen gueltigen Fortsetzungszustand. Die Welt laeuft
	// waehrenddessen weiter (AdvanceWorld). Inventar bleibt unveraendert (Verlustregeln offen).
	DefeatResult ResolvePlayerDefeat(WorldState& World, const DefeatContext& Context);
	// Beendet eine Gefangenschaft (Flucht, Befreiung, Austausch – Ausloeser offen).
	bool ReleasePlayer(WorldState& World, const std::string& RegionId);

	// --- Gefecht / taktische Uebersicht -----------------------------------------------
	bool StartSkirmish(WorldState& World, const std::string& RegionId, const std::vector<SquadState>& Squads);
	bool OpenTacticalView(WorldState& World);
	bool CloseTacticalView(WorldState& World);
	// Nur bei geoeffneter Uebersicht und nur fuer Trupps unter Spielerbefehl.
	bool IssueOrder(WorldState& World, const std::string& SquadId, ESquadOrder Order, const std::string& TargetSquadId = "");
	// Persoenlicher Kampf: der Spieler schaltet selbst Gegner aus (nur bei geschlossener Uebersicht).
	bool PlayerStrike(WorldState& World, const std::string& TargetSquadId);
	// Ein Gefechtsschritt nach Befehlen. Gibt true zurueck, solange das Gefecht laeuft.
	bool StepSkirmish(WorldState& World);

	// --- Simulation -------------------------------------------------------------------
	// Simuliert alle Regionen, in denen sich der Spieler NICHT befindet (Fern-LOD),
	// und stellt eingetroffene Nachrichten zu. Deterministisch.
	void AdvanceWorld(WorldState& World, int64_t Ticks);

	// --- Persistenz -------------------------------------------------------------------
	std::string SaveWorld(const WorldState& World);
	bool LoadWorld(const std::string& Text, WorldState& OutWorld, std::string& OutError);

	// Prueft, dass alle referenzierten Entity-/Fraktions-IDs im Register existieren.
	bool ValidateWorldAgainstRegistry(const WorldState& World, const Registry& Reg, std::vector<std::string>& OutErrors);
}
