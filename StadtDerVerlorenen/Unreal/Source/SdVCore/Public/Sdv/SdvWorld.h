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

	struct PlayerState
	{
		std::string RegionId;
		int Health = 100;                         // Platzhalterskala
		EPerspective Perspective = EPerspective::ThirdPerson;
		std::vector<std::string> Inventory;       // Item-IDs (Prototyp)
		std::map<std::string, std::string> Quests; // QuestId -> Status (Prototyp)
		bool operator==(const PlayerState&) const = default;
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
		bool operator==(const WorldState&) const = default;

		NpcRecord* FindNpc(const std::string& NpcId);
		RegionState* FindRegion(const std::string& RegionId);
		const WorldEvent* FindEvent(const std::string& EventId) const;
	};

	constexpr int SaveFormatVersion = 1;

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
