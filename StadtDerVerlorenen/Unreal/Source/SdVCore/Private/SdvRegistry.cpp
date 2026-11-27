#include "Sdv/SdvRegistry.h"

#include <map>
#include <set>

namespace sdv
{
	namespace
	{
		const std::string RegEmpty;

		std::vector<std::string> RegSplit(const std::string& S, char Sep)
		{
			std::vector<std::string> Parts;
			std::string Cur;
			for (const char C : S)
			{
				if (C == Sep) { Parts.push_back(Cur); Cur.clear(); }
				else { Cur.push_back(C); }
			}
			Parts.push_back(Cur);
			return Parts;
		}

		bool RegStartsWith(const std::string& S, const char* Prefix)
		{
			return S.rfind(Prefix, 0) == 0;
		}

		// Prueft Pflichtspalten und liefert deren Indizes.
		bool RegRequireColumns(const CsvTable& Table, const std::vector<std::string>& Names, const std::string& Source,
			std::map<std::string, int>& OutIdx, LoadReport& Report)
		{
			bool bOk = true;
			for (const std::string& Name : Names)
			{
				const int Idx = Table.Column(Name);
				if (Idx < 0)
				{
					Report.Errors.push_back(Source + ": Pflichtspalte fehlt: " + Name);
					bOk = false;
				}
				OutIdx[Name] = Idx;
			}
			return bOk;
		}
	}

	const FactionDef* Registry::FindFaction(const std::string& Id) const
	{
		for (const FactionDef& F : Factions) { if (F.Id == Id) { return &F; } }
		return nullptr;
	}

	const FactionDef* Registry::FindFactionByCategory(const std::string& Category) const
	{
		for (const FactionDef& F : Factions)
		{
			for (const std::string& C : F.RegisterCategories) { if (C == Category) { return &F; } }
		}
		return nullptr;
	}

	const EntityDef* Registry::FindEntity(const std::string& Id) const
	{
		for (const EntityDef& E : Entities) { if (E.Id == Id) { return &E; } }
		return nullptr;
	}

	const EntityDef* Registry::FindEntity(const std::string& FactionId, const std::string& Name) const
	{
		for (const EntityDef& E : Entities) { if (E.FactionId == FactionId && E.Name == Name) { return &E; } }
		return nullptr;
	}

	const std::string& Registry::Field(const EntityDef& Entity, const std::string& Column) const
	{
		for (size_t Index = 0; Index < SourceHeader.size() && Index < Entity.Original.size(); ++Index)
		{
			if (SourceHeader[Index] == Column) { return Entity.Original[Index]; }
		}
		return RegEmpty;
	}

	size_t Registry::CountFactions(EFactionType Type) const
	{
		size_t Count = 0;
		for (const FactionDef& F : Factions) { if (F.Type == Type) { ++Count; } }
		return Count;
	}

	std::string MakeSlug(const std::string& Utf8Name)
	{
		static const std::map<std::string, std::string> Translit = {
			{"\xC3\xA4", "ae"}, {"\xC3\xB6", "oe"}, {"\xC3\xBC", "ue"},
			{"\xC3\x84", "ae"}, {"\xC3\x96", "oe"}, {"\xC3\x9C", "ue"},
			{"\xC3\x9F", "ss"}, {"\xC3\xA9", "e"}, {"\xC3\xA8", "e"},
		};

		std::string Out;
		auto PushSep = [&Out]() { if (!Out.empty() && Out.back() != '_') { Out.push_back('_'); } };

		for (size_t Pos = 0; Pos < Utf8Name.size();)
		{
			const unsigned char C = static_cast<unsigned char>(Utf8Name[Pos]);
			if (C < 0x80)
			{
				if (C >= 'A' && C <= 'Z') { Out.push_back(static_cast<char>(C - 'A' + 'a')); }
				else if ((C >= 'a' && C <= 'z') || (C >= '0' && C <= '9')) { Out.push_back(static_cast<char>(C)); }
				else { PushSep(); }
				++Pos;
				continue;
			}

			size_t Len = 1;
			if ((C & 0xE0) == 0xC0) { Len = 2; }
			else if ((C & 0xF0) == 0xE0) { Len = 3; }
			else if ((C & 0xF8) == 0xF0) { Len = 4; }
			const std::string Seq = Utf8Name.substr(Pos, Len);
			const auto It = Translit.find(Seq);
			if (It != Translit.end()) { Out += It->second; }
			else { PushSep(); }
			Pos += Len;
		}
		while (!Out.empty() && Out.back() == '_') { Out.pop_back(); }
		return Out;
	}

	Registry LoadRegistry(const RegistryInputs& Inputs, LoadReport& Report)
	{
		Registry Reg;
		std::string Err;

		// --- Fraktionen / Gruppen -------------------------------------------------------
		CsvTable FactionTable;
		if (!ParseCsv(Inputs.FactionsCsv, ';', FactionTable, Err))
		{
			Report.Errors.push_back("fraktionen.csv: " + Err);
		}
		else
		{
			std::map<std::string, int> Idx;
			if (RegRequireColumns(FactionTable, {"fraktion_id", "nr", "typ", "name_canon", "register_kategorien"}, "fraktionen.csv", Idx, Report))
			{
				std::set<std::string> Ids;
				std::set<std::string> Categories;
				for (const CsvRow& Row : FactionTable.Rows)
				{
					FactionDef F;
					F.Id = Row[Idx["fraktion_id"]];
					F.Number = Row[Idx["nr"]];
					F.CanonName = Row[Idx["name_canon"]];
					const std::string& Type = Row[Idx["typ"]];
					if (Type == "FRAKTION") { F.Type = EFactionType::Fraktion; }
					else if (Type == "GRUPPE_OHNE_FRAKTION") { F.Type = EFactionType::GruppeOhneFraktion; }
					else { Report.Errors.push_back("fraktionen.csv: unbekannter Typ '" + Type + "' bei " + F.Id); }

					F.RegisterCategories = RegSplit(Row[Idx["register_kategorien"]], '|');
					if (!Ids.insert(F.Id).second) { Report.Errors.push_back("fraktionen.csv: doppelte ID " + F.Id); }
					for (const std::string& C : F.RegisterCategories)
					{
						if (!Categories.insert(C).second) { Report.Errors.push_back("fraktionen.csv: Kategorie mehrfach zugeordnet: " + C); }
					}
					Reg.Factions.push_back(F);
				}
			}
		}

		// --- Register ------------------------------------------------------------------
		CsvTable RegisterTable;
		if (!ParseCsv(Inputs.RegisterCsv, ';', RegisterTable, Err))
		{
			Report.Errors.push_back("Register: " + Err);
			return Reg;
		}
		std::map<std::string, int> RIdx;
		if (!RegRequireColumns(RegisterTable, {"herkunft", "kategorie", "bezeichnung", "stufe", "beschreibung", "canon_status"}, "Register", RIdx, Report))
		{
			return Reg;
		}
		Reg.SourceHeader = RegisterTable.Header;

		std::set<std::string> EntityIds;
		for (size_t RowIndex = 0; RowIndex < RegisterTable.Rows.size(); ++RowIndex)
		{
			const CsvRow& Row = RegisterTable.Rows[RowIndex];
			EntityDef E;
			E.SourceRow = static_cast<int>(RowIndex) + 1;
			E.Original = Row;
			E.Name = Row[RIdx["bezeichnung"]];
			const std::string Where = "Register Zeile " + std::to_string(E.SourceRow) + " (" + E.Name + ")";

			const std::string& Category = Row[RIdx["kategorie"]];
			const FactionDef* Faction = Reg.FindFactionByCategory(Category);
			if (Faction == nullptr)
			{
				Report.Errors.push_back(Where + ": Kategorie keiner Fraktion/Gruppe zugeordnet: '" + Category + "'");
				continue;
			}
			E.FactionId = Faction->Id;

			if (E.Name.empty()) { Report.Errors.push_back(Where + ": leere Bezeichnung"); continue; }
			E.Id = E.FactionId + "." + MakeSlug(E.Name);
			if (!EntityIds.insert(E.Id).second) { Report.Errors.push_back(Where + ": ID nicht eindeutig: " + E.Id); }

			std::string StageErr;
			if (!ParseStage(Row[RIdx["stufe"]], E.Stage, StageErr)) { Report.Errors.push_back(Where + ": " + StageErr); }

			E.bIsOriginalBestand = RegStartsWith(Row[RIdx["herkunft"]], "Originalbestand");
			E.EffectiveCanonStatus = Row[RIdx["canon_status"]];
			if (E.EffectiveCanonStatus.empty()) { Report.Errors.push_back(Where + ": leerer canon_status"); }
			E.bIsOptional = E.EffectiveCanonStatus.find("OPTIONAL") != std::string::npos ||
				E.Name.find("(optional)") != std::string::npos;

			Reg.Entities.push_back(E);
		}

		// --- Canon-Entscheidungen (neueste ausdrueckliche Entscheidungen) ------------------
		CsvTable DecisionTable;
		if (!ParseCsv(Inputs.DecisionsCsv, ';', DecisionTable, Err))
		{
			Report.Errors.push_back("canon_entscheidungen.csv: " + Err);
		}
		else
		{
			std::map<std::string, int> Idx;
			if (RegRequireColumns(DecisionTable, {"entscheidung_id", "fraktion_id", "bezeichnung", "feld", "wert"}, "canon_entscheidungen.csv", Idx, Report))
			{
				for (const CsvRow& Row : DecisionTable.Rows)
				{
					const std::string& DecisionId = Row[Idx["entscheidung_id"]];
					EntityDef* Target = nullptr;
					for (EntityDef& E : Reg.Entities)
					{
						if (E.FactionId == Row[Idx["fraktion_id"]] && E.Name == Row[Idx["bezeichnung"]]) { Target = &E; }
					}
					if (Target == nullptr)
					{
						Report.Errors.push_back(DecisionId + ": Zielposition nicht im Register: " + Row[Idx["fraktion_id"]] + " / " + Row[Idx["bezeichnung"]]);
						continue;
					}
					const std::string& FieldName = Row[Idx["feld"]];
					const std::string& Value = Row[Idx["wert"]];
					if (FieldName == "fraktionsrolle") { Target->FactionRole = Value; }
					else if (FieldName == "canon_status_effektiv") { Target->EffectiveCanonStatus = Value; }
					else
					{
						Report.Errors.push_back(DecisionId + ": unbekanntes Feld '" + FieldName + "'");
						continue;
					}
					Target->AppliedDecisions.push_back(DecisionId);
					Report.Notes.push_back(DecisionId + " angewendet auf " + Target->Id + ": " + FieldName + " = " + Value);
				}
			}
		}

		// Hoechstens ein Oberhaupt je Fraktion.
		std::map<std::string, int> Heads;
		for (const EntityDef& E : Reg.Entities)
		{
			if (E.FactionRole == "OBERHAUPT" && ++Heads[E.FactionId] > 1)
			{
				Report.Errors.push_back("Mehr als ein OBERHAUPT in " + E.FactionId);
			}
		}

		// --- Abgelehnte / offene Vorschlaege duerfen nicht als Erweiterung registriert sein ---
		CsvTable RejectTable;
		if (!ParseCsv(Inputs.RejectionsCsv, ';', RejectTable, Err))
		{
			Report.Errors.push_back("Ablehnungen: " + Err);
		}
		else
		{
			std::map<std::string, int> Idx;
			if (RegRequireColumns(RejectTable, {"kategorie", "bezeichnung", "status"}, "Ablehnungen", Idx, Report))
			{
				for (const CsvRow& Row : RejectTable.Rows)
				{
					const std::string& Status = Row[Idx["status"]];
					const bool bRejected = RegStartsWith(Status, "ABGELEHNT");
					const bool bOpen = RegStartsWith(Status, "OFFEN");
					if (!bRejected && !bOpen)
					{
						Report.Errors.push_back("Ablehnungen: unbekannter Status '" + Status + "'");
						continue;
					}
					const FactionDef* Faction = Reg.FindFactionByCategory(Row[Idx["kategorie"]]);
					if (Faction == nullptr)
					{
						Report.Errors.push_back("Ablehnungen: Kategorie unbekannt: '" + Row[Idx["kategorie"]] + "'");
						continue;
					}
					const EntityDef* Hit = Reg.FindEntity(Faction->Id, Row[Idx["bezeichnung"]]);
					if (Hit == nullptr) { continue; }
					if (Hit->bIsOriginalBestand)
					{
						// Ablehnung einer Einsatzvariante streicht keine aeltere Originaleinheit.
						Report.Notes.push_back("Abgelehnte Variante gleichnamig mit Originaleinheit (bleibt erhalten): " + Hit->Id);
					}
					else
					{
						Report.Errors.push_back(std::string(bRejected ? "Abgelehnter" : "Offener") +
							" Vorschlag ist als Canon registriert: " + Hit->Id);
					}
				}
			}
		}

		return Reg;
	}

	std::string ExportUnrealDataTableCsv(const Registry& Reg)
	{
		// Spaltennamen muessen den UPROPERTY-Namen von FSdVEntityRow entsprechen.
		std::string Out = "---,FactionId,DisplayName,StageRaw,StageDomain,StageForm,StageMin,StageMax,bStageApproximate,"
			"bStageConditional,StageNote,bIsOriginalBestand,bIsOptional,CanonStatusEffective,FactionRole,Description,SourceRow\n";
		for (const EntityDef& E : Reg.Entities)
		{
			auto B = [](bool V) { return std::string(V ? "True" : "False"); };
			Out += CsvQuote(E.Id) + "," + CsvQuote(E.FactionId) + "," + CsvQuote(E.Name) + "," + CsvQuote(E.Stage.Raw) + "," +
				CsvQuote(ToString(E.Stage.Domain)) + "," + CsvQuote(ToString(E.Stage.Form)) + "," +
				CsvQuote(std::to_string(E.Stage.Min)) + "," + CsvQuote(std::to_string(E.Stage.Max)) + "," +
				CsvQuote(B(E.Stage.bApproximate)) + "," + CsvQuote(B(E.Stage.bConditional)) + "," + CsvQuote(E.Stage.Note) + "," +
				CsvQuote(B(E.bIsOriginalBestand)) + "," + CsvQuote(B(E.bIsOptional)) + "," + CsvQuote(E.EffectiveCanonStatus) + "," +
				CsvQuote(E.FactionRole) + "," + CsvQuote(Reg.Field(E, "beschreibung")) + "," + CsvQuote(std::to_string(E.SourceRow)) + "\n";
		}
		return Out;
	}

	std::string ExportIdLock(const Registry& Reg)
	{
		std::string Out = "id;fraktion_id;bezeichnung\n";
		for (const EntityDef& E : Reg.Entities)
		{
			Out += E.Id + ";" + E.FactionId + ";" + CsvQuote(E.Name) + "\n";
		}
		return Out;
	}
}
