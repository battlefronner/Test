#pragma once

#include "Sdv/SdvApi.h"

#include "Sdv/SdvCsv.h"
#include "Sdv/SdvStage.h"

#include <string>
#include <vector>

namespace sdv
{
	enum class EFactionType
	{
		Fraktion,            // eine der 19 Canon-Fraktionen
		GruppeOhneFraktion   // Fraktionslose, Fauna, Flora - Registergruppen, keine Fraktion
	};

	struct FactionDef
	{
		std::string Id;          // stabil, z. B. "f05"
		std::string Number;      // "05"
		EFactionType Type = EFactionType::Fraktion;
		std::string CanonName;
		std::vector<std::string> RegisterCategories; // Schreibweisen im Register (technische Zuordnung)
	};

	// Eine Registerposition. Original enthaelt ALLE Felder der Quellzeile unveraendert
	// (gleiche Reihenfolge wie Registry::SourceHeader). Abgeleitete Felder stehen getrennt.
	struct EntityDef
	{
		std::string Id;                 // stabil: <fraktion_id>.<slug(bezeichnung)>
		std::string FactionId;
		int SourceRow = 0;              // 1-basierte Datenzeile im Register
		std::vector<std::string> Original;

		std::string Name;               // = Original["bezeichnung"]
		StageValue Stage;               // Lesart von Original["stufe"]
		bool bIsOriginalBestand = false;
		bool bIsOptional = false;
		std::string EffectiveCanonStatus;   // Original-Status, ggf. durch spaetere Canon-Entscheidung ersetzt
		std::string FactionRole;            // leer oder z. B. "OBERHAUPT" - nur aus canon_entscheidungen.csv
		std::vector<std::string> AppliedDecisions;
	};

	struct RegistryInputs
	{
		std::string FactionsCsv;     // Data/fraktionen.csv
		std::string RegisterCsv;     // Data/Canon/01_PRODUKTIONSREGISTER_279_QUELLTREU.csv
		std::string DecisionsCsv;    // Data/canon_entscheidungen.csv
		std::string RejectionsCsv;   // Data/Canon/Bestiarium_2_0_ABLEHNUNGEN_UND_OFFENE.csv
	};

	struct Registry
	{
		std::vector<FactionDef> Factions;
		std::vector<std::string> SourceHeader;
		std::vector<EntityDef> Entities;

		SDV_API const FactionDef* FindFaction(const std::string& Id) const;
		SDV_API const FactionDef* FindFactionByCategory(const std::string& Category) const;
		SDV_API const EntityDef* FindEntity(const std::string& Id) const;
		SDV_API const EntityDef* FindEntity(const std::string& FactionId, const std::string& Name) const;
		SDV_API const std::string& Field(const EntityDef& Entity, const std::string& Column) const;
		SDV_API size_t CountFactions(EFactionType Type) const;
	};

	struct LoadReport
	{
		std::vector<std::string> Errors;   // Import ungueltig, wenn nicht leer
		std::vector<std::string> Notes;    // nachvollziehbare Hinweise (keine Fehler)
		bool Ok() const { return Errors.empty(); }
	};

	// Stabiler, ASCII-only Bezeichner aus einem UTF-8-Namen (Umlaute transliteriert).
	SDV_API std::string MakeSlug(const std::string& Utf8Name);

	// Laedt und validiert alle Quellen. Bricht nicht beim ersten Fehler ab,
	// sondern sammelt alle Fehler im Report.
	SDV_API Registry LoadRegistry(const RegistryInputs& Inputs, LoadReport& OutReport);

	// Export fuer den Unreal-DataTable-Import (Zeilenstruktur FSdVEntityRow).
	SDV_API std::string ExportUnrealDataTableCsv(const Registry& Reg);

	// ID-Sperrdatei: "id;fraktion_id;bezeichnung" - dient als Regressionsschutz fuer stabile IDs.
	SDV_API std::string ExportIdLock(const Registry& Reg);
}
