// Automatisierte Tests fuer den engine-unabhaengigen SdV-Kern.
// Bewusst ohne externes Test-Framework (keine Downloads noetig).
#include "Sdv/SdvCsv.h"
#include "Sdv/SdvRegistry.h"
#include "Sdv/SdvStage.h"
#include "Sdv/SdvWorld.h"

#include <cmath>
#include <cstdio>
#include <fstream>
#include <functional>
#include <set>
#include <sstream>
#include <string>
#include <vector>

namespace
{
	int GFailures = 0;
	int GChecks = 0;
	std::string GCurrent;

	void Check(bool bCond, const std::string& What)
	{
		++GChecks;
		if (!bCond)
		{
			++GFailures;
			std::printf("  FEHLGESCHLAGEN [%s]: %s\n", GCurrent.c_str(), What.c_str());
		}
	}

	std::string ReadData(const std::string& Rel)
	{
		std::ifstream In(std::string(SDV_DATA_DIR) + "/" + Rel, std::ios::binary);
		std::ostringstream Ss;
		Ss << In.rdbuf();
		return Ss.str();
	}

	sdv::RegistryInputs RealInputs()
	{
		sdv::RegistryInputs In;
		In.FactionsCsv = ReadData("fraktionen.csv");
		In.RegisterCsv = ReadData("Canon/01_PRODUKTIONSREGISTER_279_QUELLTREU.csv");
		In.DecisionsCsv = ReadData("canon_entscheidungen.csv");
		In.RejectionsCsv = ReadData("Canon/Bestiarium_2_0_ABLEHNUNGEN_UND_OFFENE.csv");
		return In;
	}

	bool Near(double A, double B) { return std::fabs(A - B) < 1e-9; }

	const std::string EnDash = "\xE2\x80\x93";

	// ---------------------------------------------------------------------------------
	void TestCsv()
	{
		sdv::CsvTable T;
		std::string Err;
		const std::string Text = "\xEF\xBB\xBF" "a;b;c\r\n1;\"x;y\";\"sagt \"\"hallo\"\"\"\r\n\r\n2;;\n";
		Check(sdv::ParseCsv(Text, ';', T, Err), "gueltige CSV wird gelesen: " + Err);
		Check(T.Header.size() == 3 && T.Header[0] == "a", "BOM entfernt, Kopfzeile korrekt");
		Check(T.Rows.size() == 2, "Leerzeile wird uebersprungen");
		Check(T.Rows.size() == 2 && T.Rows[0][1] == "x;y", "Trennzeichen in Anfuehrungszeichen bleibt erhalten");
		Check(T.Rows.size() == 2 && T.Rows[0][2] == "sagt \"hallo\"", "doppelte Anfuehrungszeichen werden entschaerft");
		Check(T.Rows.size() == 2 && T.Rows[1][1].empty() && T.Rows[1][2].empty(), "leere Felder bleiben leer");
		Check(!sdv::ParseCsv("a;b\n1\n", ';', T, Err), "falsche Feldanzahl wird abgelehnt");
		Check(!sdv::ParseCsv("a;b\n\"1;2\n", ';', T, Err), "offenes Anfuehrungszeichen wird abgelehnt");
	}

	// ---------------------------------------------------------------------------------
	void TestStageParser()
	{
		struct Case
		{
			std::string Raw;
			bool bOk;
			sdv::EStageDomain Domain;
			sdv::EStageForm Form;
			double Min, Max;
			bool bApprox, bCond;
		};
		using D = sdv::EStageDomain;
		using F = sdv::EStageForm;
		const std::vector<Case> Cases = {
			{"7", true, D::Kampf, F::Exakt, 7, 7, false, false},
			{"8.0", true, D::Kampf, F::Exakt, 8, 8, false, false},
			{"6.4", true, D::Kampf, F::Exakt, 6.4, 6.4, false, false},
			{"3" + EnDash + "4", true, D::Kampf, F::Spanne, 3, 4, false, false},
			{"5-7", true, D::Kampf, F::Spanne, 5, 7, false, false},
			{"8.8" + EnDash + "9", true, D::Kampf, F::Spanne, 8.8, 9, false, false},
			{"8,8" + EnDash + "9", true, D::Kampf, F::Spanne, 8.8, 9, false, false},
			{"5.5" + EnDash + "5.8", true, D::Kampf, F::Spanne, 5.5, 5.8, false, false},
			{"ca. 8", true, D::Kampf, F::Exakt, 8, 8, true, false},
			{"ca. 8" + EnDash + "9 (je nach Interpretation)", true, D::Kampf, F::Spanne, 8, 9, true, true},
			{"6" + EnDash + "8 (je nach Setup)", true, D::Kampf, F::Spanne, 6, 8, false, true},
			{"10 (4.90 m)", true, D::Kampf, F::Exakt, 10, 10, false, false},
			{"9 (nur Macht, kein Duellant)", true, D::SozialeMacht, F::Exakt, 9, 9, false, false},
			{"als K\xC3\xA4mpfer unwichtig; als Machtfaktor ~10 (sozial)", true, D::SozialeMacht, F::Exakt, 10, 10, true, false},
			{"(Kampf): sekund\xC3\xA4r, etwa 5" + EnDash + "6 wenn n\xC3\xB6tig", true, D::Kampf, F::Spanne, 5, 6, true, true},
			{"8" + EnDash + "9 (als Person), Mech unterstellt: 9" + EnDash + "10", true, D::Kampf, F::Spanne, 8, 9, false, false},
			{"\xE2\x80\x94", true, D::NichtAnwendbar, F::Keine, 0, 0, false, false},
			{"OFFEN " + EnDash + " nicht im neuen Bestiarium", true, D::Unbekannt, F::Keine, 0, 0, false, false},
			{"", false, D::Unbekannt, F::Keine, 0, 0, false, false},
			{"stark", false, D::Unbekannt, F::Keine, 0, 0, false, false},
			{"11", false, D::Unbekannt, F::Keine, 0, 0, false, false},
			{"7" + EnDash + "5", false, D::Unbekannt, F::Keine, 0, 0, false, false},
		};
		for (const Case& C : Cases)
		{
			sdv::StageValue V;
			std::string Err;
			const bool bOk = sdv::ParseStage(C.Raw, V, Err);
			Check(bOk == C.bOk, "Ergebnis fuer '" + C.Raw + "' " + Err);
			Check(V.Raw == C.Raw, "Rohtext bleibt unveraendert: '" + C.Raw + "'");
			if (!bOk || !C.bOk) { continue; }
			Check(V.Domain == C.Domain, std::string("Domaene fuer '") + C.Raw + "' = " + sdv::ToString(V.Domain));
			Check(V.Form == C.Form, std::string("Form fuer '") + C.Raw + "' = " + sdv::ToString(V.Form));
			Check(Near(V.Min, C.Min) && Near(V.Max, C.Max), "Min/Max fuer '" + C.Raw + "'");
			Check(V.bApproximate == C.bApprox, "ungefaehr-Flag fuer '" + C.Raw + "'");
			Check(V.bConditional == C.bCond, "bedingt-Flag fuer '" + C.Raw + "'");
		}

		sdv::StageValue Mech;
		std::string Err;
		sdv::ParseStage("8" + EnDash + "9 (als Person), Mech unterstellt: 9" + EnDash + "10", Mech, Err);
		Check(Mech.Note == "(als Person), Mech unterstellt: 9" + EnDash + "10", "Zusatztext bleibt woertlich als Notiz erhalten");
	}

	// ---------------------------------------------------------------------------------
	void TestRegistryImport()
	{
		sdv::LoadReport Report;
		const sdv::Registry Reg = sdv::LoadRegistry(RealInputs(), Report);
		for (const std::string& E : Report.Errors) { std::printf("    Importfehler: %s\n", E.c_str()); }
		Check(Report.Ok(), "echtes Register importiert ohne Fehler");
		Check(Reg.Entities.size() == 279, "279 Registerpositionen, ist " + std::to_string(Reg.Entities.size()));
		Check(Reg.CountFactions(sdv::EFactionType::Fraktion) == 19, "genau 19 Fraktionen");
		Check(Reg.CountFactions(sdv::EFactionType::GruppeOhneFraktion) == 3, "3 Gruppen ohne Fraktion (Fraktionslose, Fauna, Flora)");

		size_t Original = 0, Expansion = 0;
		std::set<std::string> FactionsWithEntities;
		for (const sdv::EntityDef& E : Reg.Entities)
		{
			(E.bIsOriginalBestand ? Original : Expansion)++;
			FactionsWithEntities.insert(E.FactionId);
			bool bAscii = !E.Id.empty();
			for (const char C : E.Id) { bAscii = bAscii && static_cast<unsigned char>(C) < 0x80; }
			Check(bAscii, "ID ist ASCII: " + E.Id);
		}
		Check(Original == 85, "85 Ursprungspositionen, ist " + std::to_string(Original));
		Check(Expansion == 194, "194 bestaetigte Erweiterungen, ist " + std::to_string(Expansion));
		Check(FactionsWithEntities.size() == 22, "alle 19 Fraktionen + 3 Gruppen haben Eintraege");

		// Alle Originalfelder unveraendert erhalten.
		sdv::CsvTable Raw;
		std::string Err;
		sdv::ParseCsv(RealInputs().RegisterCsv, ';', Raw, Err);
		Check(Reg.SourceHeader == Raw.Header, "Kopfzeile unveraendert (inkl. UNVERBINDLICH-Spalten)");
		bool bSame = Raw.Rows.size() == Reg.Entities.size();
		for (size_t I = 0; bSame && I < Raw.Rows.size(); ++I) { bSame = Raw.Rows[I] == Reg.Entities[I].Original; }
		Check(bSame, "jedes Originalfeld jeder Zeile ist unveraendert");

		// Stabile IDs: muessen exakt der eingecheckten Sperrdatei entsprechen.
		Check(sdv::ExportIdLock(Reg) == ReadData("entity_ids.lock.csv"), "IDs entsprechen Data/entity_ids.lock.csv");
	}

	// ---------------------------------------------------------------------------------
	void TestCanonRules()
	{
		sdv::LoadReport Report;
		const sdv::Registry Reg = sdv::LoadRegistry(RealInputs(), Report);

		const sdv::FactionDef* Garde = Reg.FindFaction("f05");
		Check(Garde != nullptr && Garde->CanonName == "Eiserne Garde", "f05 = Eiserne Garde");

		const sdv::EntityDef* Praefekt = Reg.FindEntity("f05.praefekt_der_eisenwacht");
		Check(Praefekt != nullptr, "Praefekt der Eisenwacht vorhanden");
		if (Praefekt != nullptr)
		{
			Check(Praefekt->FactionRole == "OBERHAUPT", "Praefekt ist OBERHAUPT der Eisernen Garde");
			Check(Praefekt->Stage.Raw == "8.8" + EnDash + "9" && Near(Praefekt->Stage.Min, 8.8) && Near(Praefekt->Stage.Max, 9.0),
				"Praefekt Kampfstufe 8,8-9 unveraendert");
			Check(Praefekt->EffectiveCanonStatus.rfind("BEST", 0) == 0, "effektiver Status bestaetigt (Entscheidung 26.11.2026)");
			Check(Reg.Field(*Praefekt, "canon_status").rfind("ALTE QUELLE", 0) == 0, "Originalstatus bleibt im Quellfeld erhalten");
			Check(Praefekt->AppliedDecisions.size() == 2, "beide Canon-Entscheidungen protokolliert");
		}
		const sdv::EntityDef* Gardist = Reg.FindEntity("f05.gardist");
		const sdv::EntityDef* Kommandant = Reg.FindEntity("f05.kommandant_der_garde");
		Check(Gardist != nullptr && Gardist->Stage.Raw == "7" && Gardist->FactionRole.empty(), "Gardist Stufe 7, keine Fuehrungsrolle");
		Check(Kommandant != nullptr && Kommandant->Stage.Raw == "8" && Kommandant->FactionRole.empty(), "Kommandant Stufe 8, keine Fuehrungsrolle");

		size_t GardeCount = 0, Heads = 0;
		for (const sdv::EntityDef& E : Reg.Entities)
		{
			if (E.FactionId == "f05") { ++GardeCount; }
			if (!E.FactionRole.empty()) { ++Heads; }
		}
		Check(GardeCount == 3, "Eiserne Garde hat genau 3 Raenge (keine erfundenen)");
		Check(Heads == 1, "nur der Praefekt hat eine Fuehrungsrolle aus Canon-Entscheidungen");

		const sdv::EntityDef* Gold = Reg.FindEntity("f01.goldritter_hofgardist_optional");
		Check(Gold != nullptr && Gold->bIsOptional && Gold->Stage.Raw == "6.5", "Goldritter/Hofgardist bleibt optional, Stufe 6.5");

		const sdv::EntityDef* Muenz = Reg.FindEntity("f14.muenzherr");
		const sdv::EntityDef* Schwarz = Reg.FindEntity("f13.schwarzhaendler");
		Check(Muenz != nullptr && Muenz->Stage.Domain == sdv::EStageDomain::SozialeMacht && !Muenz->Stage.HasCombatValue(),
			"Muenzherr: soziale Macht, kein Kampfwert");
		Check(Schwarz != nullptr && Schwarz->Stage.Domain == sdv::EStageDomain::SozialeMacht && !Schwarz->Stage.HasCombatValue(),
			"Schwarzhaendler: soziale Macht, kein Kampfwert");
		for (const sdv::EntityDef& E : Reg.Entities)
		{
			if (Reg.Field(E, "canon_korrektur_oder_warnung").find("Machtstufe") != std::string::npos)
			{
				Check(E.Stage.Domain == sdv::EStageDomain::SozialeMacht, "Machtstufen-Warnung => Domaene SozialeMacht: " + E.Id);
			}
		}

		const sdv::EntityDef* Flinte = Reg.FindEntity("f01.schildflinte");
		Check(Flinte != nullptr && Flinte->Stage.Domain == sdv::EStageDomain::Unbekannt && !Flinte->Stage.HasCombatValue(),
			"Schildflinte: Stufe unbekannt, kein erfundener Wert");

		const sdv::EntityDef* Lands = Reg.FindEntity("f12.landsknecht");
		Check(Lands != nullptr && Near(Lands->Stage.Min, 5) && Near(Lands->Stage.Max, 7), "Landsknecht f12, Stufe 5-7");

		// Abgelehnte/offene Vorschlaege
		Check(Reg.FindEntity("f15.verborgener_bote") != nullptr, "Verborgener Bote (Stille Bruderschaft) ist bestaetigt");
		Check(Reg.FindEntity("f09.verborgener_bote") == nullptr, "Verborgener Bote (Nachtschatten) ist abgelehnt und nicht registriert");
		for (const char* Open : {"Relikth\xC3\xBCter", "Ordensreitknecht", "F\xC3\xA4hrtenleser", "Gassenw\xC3\xA4" "chter"})
		{
			bool bFound = false;
			for (const sdv::EntityDef& E : Reg.Entities) { bFound = bFound || E.Name == Open; }
			Check(!bFound, std::string("offener Vorschlag nicht registriert: ") + Open);
		}

		// Flora/Fauna: keine Kampfstufe erfunden
		for (const sdv::EntityDef& E : Reg.Entities)
		{
			if (E.FactionId == "g21" || E.FactionId == "g22")
			{
				Check(E.Stage.Domain == sdv::EStageDomain::NichtAnwendbar, "Flora/Fauna ohne Stufe: " + E.Id);
			}
		}
	}

	// ---------------------------------------------------------------------------------
	void TestRegistryRejectsBadData()
	{
		auto HasError = [](const sdv::LoadReport& R, const std::string& Needle)
		{
			for (const std::string& E : R.Errors) { if (E.find(Needle) != std::string::npos) { return true; } }
			return false;
		};
		const std::string Head = "herkunft;kategorie;bezeichnung;stufe;beschreibung;canon_status\n";

		{
			sdv::RegistryInputs In = RealInputs();
			In.RegisterCsv = Head + "Explizite Erweiterungswahl 26.11.2026;09 Nachtschatten;Verborgener Bote;3;x;BEST\xC3\x84TIGTE ERWEITERUNG\n";
			In.DecisionsCsv = "entscheidung_id;fraktion_id;bezeichnung;feld;wert\n";
			sdv::LoadReport R;
			sdv::LoadRegistry(In, R);
			Check(HasError(R, "Abgelehnter Vorschlag ist als Canon registriert: f09.verborgener_bote"), "eingeschleuster abgelehnter Vorschlag wird erkannt");
		}
		{
			sdv::RegistryInputs In = RealInputs();
			In.RegisterCsv = Head + "Originalbestand;Erfundene Fraktion;Niemand;3;x;y\n";
			In.DecisionsCsv = "entscheidung_id;fraktion_id;bezeichnung;feld;wert\n";
			sdv::LoadReport R;
			sdv::LoadRegistry(In, R);
			Check(HasError(R, "Kategorie keiner Fraktion/Gruppe zugeordnet"), "unbekannte Fraktion wird abgelehnt");
		}
		{
			sdv::RegistryInputs In = RealInputs();
			In.RegisterCsv = Head + "Originalbestand;Orden;Kreuzritter;6;x;y\nOriginalbestand;02 Orden;Kreuzritter;6;x;y\n";
			In.DecisionsCsv = "entscheidung_id;fraktion_id;bezeichnung;feld;wert\n";
			sdv::LoadReport R;
			sdv::LoadRegistry(In, R);
			Check(HasError(R, "ID nicht eindeutig"), "doppelte Position wird abgelehnt");
		}
		{
			sdv::RegistryInputs In = RealInputs();
			In.DecisionsCsv = "entscheidung_id;fraktion_id;bezeichnung;feld;wert\nX1;f05;Gardist;kampfstufe;9\n";
			sdv::LoadReport R;
			sdv::LoadRegistry(In, R);
			Check(HasError(R, "unbekanntes Feld 'kampfstufe'"), "Entscheidung darf keine Kampfstufe ueberschreiben");
		}
		{
			sdv::RegistryInputs In = RealInputs();
			In.DecisionsCsv = "entscheidung_id;fraktion_id;bezeichnung;feld;wert\nX1;f05;Gardist;fraktionsrolle;OBERHAUPT\nX2;f05;Kommandant der Garde;fraktionsrolle;OBERHAUPT\n";
			sdv::LoadReport R;
			sdv::LoadRegistry(In, R);
			Check(HasError(R, "Mehr als ein OBERHAUPT in f05"), "zwei Oberhaeupter werden abgelehnt");
		}
		{
			sdv::RegistryInputs In = RealInputs();
			In.RegisterCsv = Head + "Originalbestand;Orden;Kreuzritter;stark;x;y\n";
			In.DecisionsCsv = "entscheidung_id;fraktion_id;bezeichnung;feld;wert\n";
			sdv::LoadReport R;
			sdv::LoadRegistry(In, R);
			Check(HasError(R, "Stufe ohne Zahl"), "unlesbare Stufe wird gemeldet statt geraten");
		}
	}

	// ---------------------------------------------------------------------------------
	// Prototyp-Welt: Regionen-IDs sind technische Platzhalter, keine Canon-Orte.
	sdv::WorldState MakeSliceWorld()
	{
		// Basis ist die echte Slice-Belegung; die ferne Region wird fuer kurze Tests beschleunigt.
		sdv::WorldState W = sdv::CreateSliceWorld();
		W.Player.Health = 80;
		sdv::RegionState* Fern = W.FindRegion("proto.fern_a");
		Fern->Control = 30;
		Fern->PressurePerTick = 10;
		Fern->MessengerTravelTicks = 5;
		return W;
	}

	sdv::WorldState SaveLoad(const sdv::WorldState& W)
	{
		sdv::WorldState Out;
		std::string Err;
		const bool bOk = sdv::LoadWorld(sdv::SaveWorld(W), Out, Err);
		Check(bOk, "Savegame laedt: " + Err);
		return Out;
	}

	void TestPerspectiveKeepsState()
	{
		sdv::WorldState W = MakeSliceWorld();
		const sdv::PlayerState Before = W.Player;
		sdv::TogglePerspective(W);
		Check(W.Player.Perspective == sdv::EPerspective::FirstPerson, "Wechsel zu First Person");
		sdv::PlayerState Cmp = W.Player;
		Cmp.Perspective = Before.Perspective;
		Check(Cmp == Before, "Leben/Inventar/Quests unveraendert nach Perspektivwechsel");
		sdv::TogglePerspective(W);
		Check(W.Player == Before, "zurueck zu Third Person, Zustand identisch");
	}

	void TestEncounterMemoryPersists()
	{
		sdv::WorldState W = MakeSliceWorld();
		Check(sdv::RecordEncounter(W, "npc.f01.stadtwache.0001", sdv::EEncounterOutcome::SpielerSiegt), "Begegnung erfasst");
		Check(!sdv::RecordEncounter(W, "npc.unbekannt", sdv::EEncounterOutcome::Verschont), "unbekannter NPC wird abgelehnt");
		const sdv::NpcRecord Expected = *W.FindNpc("npc.f01.stadtwache.0001");
		Check(Expected.Memories.size() == 1 && Expected.bRivalOfPlayer && Expected.RelationshipToPlayer < 0, "Erinnerung + Rivalitaet gesetzt");

		sdv::MovePlayer(W, "proto.umland");     // Gebietswechsel
		sdv::WorldState Loaded = SaveLoad(W);   // neues Laden
		sdv::NpcRecord* After = Loaded.FindNpc("npc.f01.stadtwache.0001");
		Check(After != nullptr && *After == Expected, "Beziehung und Erinnerung nach Gebietswechsel + Laden identisch");
		Check(Loaded == W, "gesamter Weltzustand nach Save/Load identisch");
	}

	void TestRemoteEventAndJournal()
	{
		sdv::WorldState W = MakeSliceWorld();
		sdv::AdvanceWorld(W, 2);
		Check(W.EventLog.empty(), "noch kein Ereignis nach 2 Ticks");
		sdv::AdvanceWorld(W, 1);
		Check(W.EventLog.size() == 1, "Kontrollwechsel in ferner Region nach 3 Ticks");
		if (W.EventLog.size() != 1) { return; }
		const sdv::WorldEvent Ev = W.EventLog[0];
		Check(Ev.Tick == 3 && Ev.RegionId == "proto.fern_a" && Ev.FromFactionId == "f17" && Ev.ToFactionId == "f19" &&
			Ev.Source == "FERNSIMULATION", "Ereignis mit Quelle, Zeit und Fraktionen protokolliert");
		Check(W.FindRegion("proto.fern_a")->ControllerFactionId == "f19", "Fraktionszustand der Region geaendert");
		Check(W.Journal.empty(), "Journal kennt das Ereignis noch nicht (nicht allwissend)");
		Check(W.Messages.size() == 1, "Bote ist unterwegs");

		sdv::AdvanceWorld(W, 10);
		Check(W.Journal.empty(), "Bote angekommen, aber Spieler nicht im Zielgebiet: weiterhin unbekannt");

		sdv::WorldState Loaded = SaveLoad(W);
		Check(Loaded == W, "Zustand mit wartender Nachricht uebersteht Save/Load");
		Check(Loaded.FindRegion("proto.fern_a")->ControllerFactionId == "f19", "Weltstatus nach Laden korrekt");

		sdv::MovePlayer(Loaded, "proto.umland");
		Check(Loaded.Journal.size() == 1 && Loaded.Journal[0].EventId == Ev.EventId && Loaded.Journal[0].Channel == "BOTE",
			"Journal uebernimmt Ereignis erst ueber In-World-Quelle (Bote) vor Ort");
		Check(Loaded.Messages.empty(), "zugestellte Nachricht ist verbraucht");
	}

	void TestDeterministicResume()
	{
		sdv::WorldState Straight = MakeSliceWorld();
		sdv::AdvanceWorld(Straight, 20);

		sdv::WorldState Split = MakeSliceWorld();
		sdv::AdvanceWorld(Split, 4);
		Split = SaveLoad(Split);
		sdv::AdvanceWorld(Split, 16);
		Check(Split == Straight, "Speichern mitten in der Simulation aendert das Ergebnis nicht");
	}

	void TestLocalRegionNotRemoteSimulated()
	{
		sdv::WorldState W = MakeSliceWorld();
		sdv::MovePlayer(W, "proto.fern_a");
		sdv::AdvanceWorld(W, 10);
		Check(W.EventLog.empty(), "Region mit Spieler wird nicht von der Fernsimulation entschieden");
	}

	void TestSaveRejectsCorruptData()
	{
		sdv::WorldState Out;
		std::string Err;
		const std::string Good = sdv::SaveWorld(MakeSliceWorld());
		Check(!sdv::LoadWorld("", Out, Err), "leeres Savegame abgelehnt");
		Check(!sdv::LoadWorld("SDVSAVE\t99\nEND\n", Out, Err), "fremde Version abgelehnt");
		Check(!sdv::LoadWorld(Good.substr(0, Good.size() - 4), Out, Err), "abgeschnittenes Savegame abgelehnt");
		Check(!sdv::LoadWorld("SDVSAVE\t1\nMEM\tnpc.x\t1\tK\tp\t0\nEND\n", Out, Err), "Erinnerung ohne NPC abgelehnt");
		Check(!sdv::LoadWorld("SDVSAVE\t1\nUNSINN\nEND\n", Out, Err), "unbekannter Datensatz abgelehnt");

		sdv::WorldState Tricky = MakeSliceWorld();
		Tricky.Player.Inventory.push_back("mit\ttab\nund\\backslash");
		Check(SaveLoad(Tricky) == Tricky, "Sonderzeichen werden verlustfrei gespeichert");
	}

	sdv::SquadState MakeSquad(const char* Id, const char* Faction, const char* Entity, int Members, bool bPlayer)
	{
		sdv::SquadState S;
		S.SquadId = Id; S.FactionId = Faction; S.EntityId = Entity; S.Members = Members; S.bPlayerCommand = bPlayer;
		return S;
	}
	std::vector<sdv::SquadState> SliceSquads();

	void TestWorldReferencesRegistry()
	{
		sdv::LoadReport Report;
		const sdv::Registry Reg = sdv::LoadRegistry(RealInputs(), Report);
		std::vector<std::string> Errors;
		sdv::WorldState Good = MakeSliceWorld();
		sdv::StartSkirmish(Good, "proto.stadtzone", SliceSquads());
		Check(sdv::ValidateWorldAgainstRegistry(Good, Reg, Errors), "Testwelt inkl. Gefechtstrupps referenziert nur registrierte IDs");
		for (const std::string& E : Errors) { std::printf("    %s\n", E.c_str()); }

		sdv::WorldState Bad = MakeSliceWorld();
		Bad.Npcs[0].EntityId = "f01.erfundene_einheit";
		Bad.Regions[0].ControllerFactionId = "g21";
		Errors.clear();
		Check(!sdv::ValidateWorldAgainstRegistry(Bad, Reg, Errors) && Errors.size() == 2, "unbekannte Einheit und Nicht-Fraktion als Gebietsherr erkannt");
	}

	// ---------------------------------------------------------------------------------
	void TestDefeatOutcomes()
	{
		{
			sdv::WorldState W = MakeSliceWorld();
			sdv::DefeatContext C;
			C.VictorNpcId = "npc.f01.stadtwache.0001";
			C.VictorFactionId = "f01";
			C.bVictorTakesPrisoners = true;
			const std::vector<std::string> Inv = W.Player.Inventory;
			const sdv::DefeatResult R = sdv::ResolvePlayerDefeat(W, C);
			Check(R.Outcome == sdv::EDefeatOutcome::Gefangen, "Sieger nimmt Gefangene -> Gefangenschaft");
			Check(W.Player.Status == sdv::EPlayerStatus::Gefangen && W.Player.CaptorFactionId == "f01", "Gefangenschaft bei f01");
			Check(W.Player.Health > 0 && W.Player.bWounded, "kein Game Over: Spieler lebt, ist verwundet");
			Check(W.Player.Inventory == Inv, "Inventar unveraendert (Verlustregeln offen)");
			Check(W.Tick == R.TicksPassed && R.TicksPassed > 0, "Welt laeuft waehrend der Niederlage weiter");
			const sdv::NpcRecord* N = W.FindNpc("npc.f01.stadtwache.0001");
			Check(N != nullptr && !N->Memories.empty() && N->Memories.back().Kind == "SPIELER_BESIEGT", "Sieger erinnert sich an den Sieg");
			Check(!sdv::StartSkirmish(W, "proto.stadtzone", {MakeSquad("s1", "f17", "f17.milizsoldat", 3, true)}), "kein Gefecht in Gefangenschaft");

			sdv::WorldState Loaded = SaveLoad(W);
			Check(Loaded == W, "Gefangenschaft uebersteht Save/Load");
			Check(sdv::ReleasePlayer(Loaded, "proto.umland") && Loaded.Player.Status == sdv::EPlayerStatus::Frei &&
				Loaded.Player.CaptorFactionId.empty() && Loaded.Player.RegionId == "proto.umland", "Freilassung fuehrt in gueltigen Zustand");
			Check(!sdv::ReleasePlayer(Loaded, "proto.umland"), "Freilassung nur aus Gefangenschaft");
		}
		{
			sdv::WorldState W = MakeSliceWorld();
			sdv::DefeatContext C;
			C.VictorFactionId = "f19";
			C.bVictorTakesPrisoners = true;
			C.AllyFactionId = "f17";
			C.SafeRegionId = "proto.umland";
			Check(sdv::ResolvePlayerDefeat(W, C).Outcome == sdv::EDefeatOutcome::Gerettet && W.Player.RegionId == "proto.umland" &&
				W.Player.Status == sdv::EPlayerStatus::Frei, "Verbuendete in der Naehe -> Rettung in sicheres Gebiet");
		}
		{
			sdv::WorldState W = MakeSliceWorld();
			sdv::DefeatContext C;
			C.VictorFactionId = "f19";
			Check(sdv::ResolvePlayerDefeat(W, C).Outcome == sdv::EDefeatOutcome::Verletzt && W.Player.RegionId == "proto.stadtzone" &&
				W.Player.Status == sdv::EPlayerStatus::Frei && W.Player.bWounded, "keine Gefangennahme, keine Hilfe -> verletzt zurueckgelassen");
		}
	}

	std::vector<sdv::SquadState> SliceSquads()
	{
		sdv::SquadState Own = MakeSquad("trupp.miliz", "f17", "f17.milizsoldat", 4, true);
		sdv::SquadState Foe = MakeSquad("trupp.untote", "f19", "f19.zombie", 6, false);
		Foe.Order = sdv::ESquadOrder::Angreifen;
		Foe.TargetSquadId = "trupp.miliz";
		return {Own, Foe};
	}

	void TestTacticalSkirmish()
	{
		sdv::WorldState W = MakeSliceWorld();
		Check(!sdv::OpenTacticalView(W), "Uebersicht ohne Gefecht nicht moeglich");
		Check(sdv::StartSkirmish(W, "proto.stadtzone", SliceSquads()), "Gefecht beginnt");
		Check(!sdv::StartSkirmish(W, "proto.stadtzone", SliceSquads()), "kein zweites gleichzeitiges Gefecht");

		Check(!sdv::IssueOrder(W, "trupp.miliz", sdv::ESquadOrder::Angreifen, "trupp.untote"), "Befehl nur bei geoeffneter Uebersicht");
		Check(sdv::OpenTacticalView(W), "taktische Uebersicht oeffnet");
		Check(!sdv::IssueOrder(W, "trupp.untote", sdv::ESquadOrder::Rueckzug), "gegnerische Trupps nehmen keine Befehle an");
		Check(!sdv::IssueOrder(W, "trupp.miliz", sdv::ESquadOrder::Angreifen, "trupp.miliz"), "kein Angriff auf eigene Trupps");
		Check(sdv::IssueOrder(W, "trupp.miliz", sdv::ESquadOrder::Angreifen, "trupp.untote"), "Angriffsbefehl erteilt");
		Check(!sdv::PlayerStrike(W, "trupp.untote"), "persoenlicher Kampf erst nach Schliessen der Uebersicht");

		sdv::WorldState Mid = SaveLoad(W);
		Check(Mid == W, "laufendes Gefecht mit Befehl uebersteht Save/Load");

		Check(sdv::CloseTacticalView(W), "zurueck in den persoenlichen Kampf");
		Check(sdv::PlayerStrike(W, "trupp.untote") && W.Battle.FindSquad("trupp.untote")->Members == 5, "Spieler kaempft persoenlich weiter");

		int Steps = 0;
		while (sdv::StepSkirmish(W) && Steps < 50) { ++Steps; }
		Check(Steps < 50, "Gefecht endet");
		Check(W.Battle.SkirmishId.empty(), "Gefechtszustand aufgeraeumt");
		Check(!W.EventLog.empty() && W.EventLog.back().Source == "LOKAL", "Gefechtsausgang protokolliert");
		Check(!W.Journal.empty() && W.Journal.back().Channel == "BEOBACHTUNG", "selbst erlebtes Gefecht steht im Journal");
	}

	void TestRetreatOrder()
	{
		sdv::WorldState W = MakeSliceWorld();
		sdv::StartSkirmish(W, "proto.stadtzone", SliceSquads());
		sdv::OpenTacticalView(W);
		Check(sdv::IssueOrder(W, "trupp.miliz", sdv::ESquadOrder::Rueckzug), "Rueckzugsbefehl");
		Check(!sdv::StepSkirmish(W), "Gefecht endet nach Rueckzug");
		Check(W.EventLog.back().Type == "GEFECHT_BEENDET", "Ausgang ohne Sieg protokolliert");
	}

	void TestSaveMigrationV1()
	{
		const std::string V1 = "SDVSAVE\t1\nTICK\t7\nSEQ\t3\nPLAYER\tproto.stadtzone\t55\tFP\nINV\titem.proto.waffe\nEND\n";
		sdv::WorldState W;
		std::string Err;
		Check(sdv::LoadWorld(V1, W, Err), "v1-Savegame wird migriert: " + Err);
		Check(W.Tick == 7 && W.Player.Health == 55 && W.Player.Perspective == sdv::EPerspective::FirstPerson &&
			W.Player.Status == sdv::EPlayerStatus::Frei && !W.Player.bWounded && W.Battle.SkirmishId.empty(), "v1-Werte uebernommen, neue Felder mit Standardwerten");
		Check(sdv::SaveWorld(W).rfind("SDVSAVE\t4\n", 0) == 0, "erneutes Speichern schreibt aktuelle Version");
		Check(!sdv::LoadWorld("SDVSAVE\t1\nSKIRMISH\tg\tr\t0\nEND\n", W, Err), "v2-Datensaetze in v1-Datei abgelehnt");
		Check(!sdv::LoadWorld("SDVSAVE\t2\nPLAYER\tr\t5\tTP\tGEFANGEN\t\t0\nEND\n", W, Err), "Gefangenschaft ohne Fraktion abgelehnt");
	}

	// ---------------------------------------------------------------------------------
	sdv::Registry LoadReal()
	{
		sdv::LoadReport Report;
		return sdv::LoadRegistry(RealInputs(), Report);
	}

	size_t CountNpcs(const sdv::WorldState& W, const std::string& EntityId)
	{
		size_t N = 0;
		for (const sdv::NpcRecord& R : W.Npcs) { if (R.EntityId == EntityId) { ++N; } }
		return N;
	}

	void TestSliceWorldDefinition()
	{
		const sdv::Registry Reg = LoadReal();
		const sdv::WorldState W = sdv::CreateSliceWorld();
		std::vector<std::string> Errors;
		Check(sdv::ValidateWorldAgainstRegistry(W, Reg, Errors), "Slice-Welt nutzt nur registrierte Einheiten und Canon-Fraktionen");
		for (const std::string& E : Errors) { std::printf("    %s\n", E.c_str()); }
		Check(CountNpcs(W, "f01.stadtwache") == 3 && CountNpcs(W, "f17.milizsoldat") == 3 && CountNpcs(W, "f19.zombie") == 4, "Belegung 3 Stadtwachen, 3 Milizsoldaten, 4 Zombies");
		bool bOk = true;
		for (const sdv::NpcRecord& N : W.Npcs) { bOk = bOk && (N.bHostileToPlayer == (N.FactionId == "f19")); }
		Check(bOk, "zu Beginn sind nur Untote feindselig");
		Check(W.FindRegion("proto.stadtzone")->bHasHolding, "Stadtzone hat einen Gewahrsam");
		Check(SaveLoad(W) == W, "Slice-Welt uebersteht Save/Load");
	}

	void TestAggressionAndRival()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		Check(sdv::ReportPlayerAggression(W, "npc.f01.stadtwache.0001"), "Angriff gemeldet");
		bool bGuards = true;
		for (const sdv::NpcRecord& N : W.Npcs) { if (N.FactionId == "f01") { bGuards = bGuards && N.bHostileToPlayer; } }
		Check(bGuards, "alle Stadtwachen der Region werden feindselig");
		Check(!W.FindNpc("npc.f17.milizsoldat.0001")->bHostileToPlayer, "andere Fraktionen bleiben unbeteiligt");

		Check(sdv::ReportNpcIncapacitated(W, "npc.f01.stadtwache.0001", true), "Wache kampfunfaehig");
		Check(!sdv::ReportNpcIncapacitated(W, "npc.f01.stadtwache.0001", true), "nicht doppelt kampfunfaehig");
		const sdv::NpcRecord* N = W.FindNpc("npc.f01.stadtwache.0001");
		Check(N->bRivalOfPlayer && N->Memories.size() == 1, "besiegte Wache wird Rivale und erinnert sich");
		sdv::AdvanceWorld(W, 29);
		Check(W.FindNpc("npc.f01.stadtwache.0001")->bIncapacitated, "Erholung noch nicht abgeschlossen");
		sdv::AdvanceWorld(W, 1);
		N = W.FindNpc("npc.f01.stadtwache.0001");
		Check(!N->bIncapacitated && N->bHostileToPlayer, "Rivale kehrt zurueck und bleibt feindselig");
	}

	void TestUseItem()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		W.Player.Health = 30;
		W.Player.bWounded = true;
		Check(sdv::UseItem(W, "item.proto.verband") && W.Player.Health == 70 && !W.Player.bWounded, "Verband heilt und versorgt die Wunde");
		Check(sdv::UseItem(W, "item.proto.verband") && W.Player.Health == 100, "Heilung begrenzt auf Maximum");
		Check(!sdv::UseItem(W, "item.proto.verband"), "ohne Verband keine Heilung");
		Check(!sdv::UseItem(W, "item.proto.waffe"), "Waffe ist kein Verbrauchsgegenstand");
	}

	void TestDamageLeadsToDefeat()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		sdv::DefeatContext C;
		C.VictorFactionId = "f01";
		C.bVictorTakesPrisoners = true;
		Check(!sdv::ApplyPlayerDamage(W, 60, C).bHappened && W.Player.Health == 40, "Schaden ohne Niederlage");
		const sdv::DefeatResult R = sdv::ApplyPlayerDamage(W, 60, C);
		Check(R.bHappened && R.Outcome == sdv::EDefeatOutcome::Gefangen, "0 Lebenspunkte -> Niederlage");
		Check(W.Player.Pos == W.FindRegion("proto.stadtzone")->Holding, "Spieler im Gewahrsam der Stadtzone");
		const int Hp = W.Player.Health;
		Check(!sdv::ApplyPlayerDamage(W, 50, C).bHappened && W.Player.Health == Hp, "in Gefangenschaft kein weiterer Schaden");
	}

	void TestNpcDrivenSkirmish()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		sdv::MovePlayer(W, "proto.umland");
		Check(sdv::StartSkirmishFromNpcs(W, "proto.umland", "trupp.miliz", "trupp.untote"), "Gefecht aus NPC-Trupps");
		const sdv::SquadState* Own = W.Battle.FindSquad("trupp.miliz");
		const sdv::SquadState* Foe = W.Battle.FindSquad("trupp.untote");
		Check(Own && Foe && Own->Members == 3 && Foe->Members == 4 && Own->bPlayerCommand && !Foe->bPlayerCommand, "Trupps korrekt gezaehlt");
		Check(Foe && Foe->Order == sdv::ESquadOrder::Angreifen && Foe->TargetSquadId == "trupp.miliz", "Untote greifen an");

		for (int I = 1; I <= 3; ++I) { sdv::ReportNpcIncapacitated(W, "npc.f19.zombie.000" + std::to_string(I), I % 2 == 1); }
		Check(!W.Battle.SkirmishId.empty() && W.Battle.FindSquad("trupp.untote")->Members == 1, "Verluste werden gezaehlt, Gefecht laeuft");
		sdv::WorldState Mid = SaveLoad(W);
		Check(Mid == W, "Gefecht mit Verlusten uebersteht Save/Load");
		sdv::AdvanceWorld(W, 40);
		Check(W.FindNpc("npc.f19.zombie.0001")->bIncapacitated, "keine Erholung waehrend des Gefechts");
		sdv::ReportNpcIncapacitated(W, "npc.f19.zombie.0004", true);
		Check(W.Battle.SkirmishId.empty(), "letzter Gegner -> Gefecht gewonnen");
		Check(W.EventLog.back().Type == "GEFECHT_GEWONNEN" && W.Journal.back().Channel == "BEOBACHTUNG", "Sieg protokolliert und im Journal");
		sdv::AdvanceWorld(W, 30);
		Check(!W.FindNpc("npc.f19.zombie.0001")->bIncapacitated, "nach dem Gefecht erholen sich Kampfunfaehige");
	}

	void TestDescribeJournal()
	{
		const sdv::Registry Reg = LoadReal();
		sdv::WorldState W = MakeSliceWorld();
		sdv::MovePlayer(W, "proto.umland");
		sdv::AdvanceWorld(W, 10);
		Check(W.Journal.size() == 1, "Botennachricht im Umland erhalten");
		if (W.Journal.empty()) { return; }
		const std::string T = sdv::DescribeJournalEntry(W, Reg, W.Journal[0]);
		Check(T.find("Bote") != std::string::npos && T.find("Ferne Region A") != std::string::npos &&
			T.find("Miliz und St\xC3\xA4" "dter") != std::string::npos && T.find("Nekromanten und Untote") != std::string::npos,
			"Journaltext nennt Quelle, Ort und Canon-Fraktionsnamen: " + T);
	}

	void TestFullSliceFlow()
	{
		const sdv::Registry Reg = LoadReal();
		sdv::WorldState W = sdv::CreateSliceWorld();

		// 1. Persoenlicher Konflikt in der Stadt
		sdv::ReportPlayerAggression(W, "npc.f01.stadtwache.0002");
		sdv::ReportNpcIncapacitated(W, "npc.f01.stadtwache.0002", true);
		sdv::DefeatContext Guard;
		Guard.VictorNpcId = "npc.f01.stadtwache.0001";
		Guard.VictorFactionId = "f01";
		Guard.bVictorTakesPrisoners = true;
		sdv::DefeatResult R = sdv::ApplyPlayerDamage(W, 200, Guard);
		Check(R.Outcome == sdv::EDefeatOutcome::Gefangen, "Ablauf: von Wachen gefangen genommen");
		W = SaveLoad(W);
		Check(W.Player.Status == sdv::EPlayerStatus::Gefangen, "Ablauf: Gefangenschaft nach Laden");

		// 2. Freilassung, Weg ins Umland
		Check(sdv::ReleasePlayer(W, "proto.stadtzone"), "Ablauf: Freilassung");
		Check(W.FindNpc("npc.f01.stadtwache.0002")->bHostileToPlayer, "Ablauf: Rivale bleibt feindselig");
		Check(!W.FindNpc("npc.f01.stadtwache.0003")->bHostileToPlayer, "Ablauf: uebrige Wachen beruhigt");
		sdv::MovePlayer(W, "proto.umland");

		// 3. Gefecht mit taktischem Befehl, Sieg
		Check(sdv::StartSkirmishFromNpcs(W, "proto.umland", "trupp.miliz", "trupp.untote"), "Ablauf: Gefecht beginnt");
		sdv::OpenTacticalView(W);
		Check(sdv::IssueOrder(W, "trupp.miliz", sdv::ESquadOrder::Angreifen, "trupp.untote"), "Ablauf: Befehl erteilt");
		sdv::CloseTacticalView(W);
		for (int I = 1; I <= 4; ++I) { sdv::ReportNpcIncapacitated(W, "npc.f19.zombie.000" + std::to_string(I), I <= 2); }
		Check(W.Battle.SkirmishId.empty() && W.EventLog.back().Type == "GEFECHT_GEWONNEN", "Ablauf: Gefecht gewonnen");

		// 4. Ferne Welt laeuft weiter; Nachricht erreicht den Spieler im Umland
		size_t Guard2 = 0;
		while (W.Journal.size() < 2 && Guard2++ < 100) { sdv::AdvanceWorld(W, 1); }
		Check(W.Journal.size() == 2, "Ablauf: Botennachricht ueber fernen Kontrollwechsel im Journal");
		Check(W.FindRegion("proto.fern_a")->ControllerFactionId == "f19", "Ablauf: ferne Region gewechselt");

		// 5. Speichern/Laden des Endzustands
		std::vector<std::string> Errors;
		Check(SaveLoad(W) == W, "Ablauf: Endzustand uebersteht Save/Load");
		Check(sdv::ValidateWorldAgainstRegistry(W, Reg, Errors), "Ablauf: Endzustand referenziert nur Registerdaten");
		for (const sdv::JournalEntry& J : W.Journal) { std::printf("    Journal: %s\n", sdv::DescribeJournalEntry(W, Reg, J).c_str()); }
	}

	void TestPositionsExact()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		W.Player.Pos = sdv::Vec3{0.1, -1234.5678901234567, 1e-7};
		W.Npcs[0].Pos = sdv::Vec3{1.0 / 3.0, 2.0 / 3.0, -0.0};
		Check(SaveLoad(W) == W, "Positionen werden verlustfrei gespeichert");
	}

	void TestSaveMigrationV2()
	{
		const std::string V2 = "SDVSAVE\t2\nTICK\t5\nSEQ\t2\nPLAYER\tproto.umland\t40\tTP\tFREI\t\t1\n"
			"NPC\tnpc.x\tf01.stadtwache\tf01\tproto.umland\t-5\t1\n"
			"REGION\tproto.umland\tf17\t100\t\t0\t\t0\nEND\n";
		sdv::WorldState W;
		std::string Err;
		Check(sdv::LoadWorld(V2, W, Err), "v2-Savegame wird migriert: " + Err);
		Check(W.Player.bWounded && W.Npcs.size() == 1 && W.Npcs[0].bRivalOfPlayer && !W.Npcs[0].bIncapacitated &&
			W.Regions.size() == 1 && W.Regions[0].Label.empty(), "v2-Werte uebernommen, neue Felder mit Standardwerten");
	}

	void TestNoDefeatLoop()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		sdv::MovePlayer(W, "proto.umland");
		// Untote verfolgen den Spieler bis zum Sammelpunkt des Umlands.
		for (sdv::NpcRecord& N : W.Npcs) { if (N.FactionId == "f19") { N.Pos = sdv::Vec3{1500.0, 0.0, 100.0}; } }
		sdv::DefeatContext C;
		C.VictorFactionId = "f19";
		const sdv::DefeatResult R = sdv::ApplyPlayerDamage(W, 500, C);
		Check(R.bHappened && R.Outcome == sdv::EDefeatOutcome::Verletzt, "Niederlage gegen Untote: verwundet");
		bool bHome = true;
		for (const sdv::NpcRecord& N : W.Npcs) { if (N.FactionId == "f19") { bHome = bHome && N.Pos == N.Home; } }
		Check(bHome, "Verfolger kehren zu ihrem Ausgangspunkt zurueck");
		Check(!sdv::ApplyPlayerDamage(W, 500, C).bHappened && W.Player.Health == 20, "Schonfrist: kein sofortiger erneuter Schaden");
		sdv::AdvanceWorld(W, 5);
		Check(sdv::ApplyPlayerDamage(W, 5, C).bHappened == false && W.Player.Health == 15, "nach der Schonfrist wirkt Schaden wieder");
		Check(SaveLoad(W) == W, "Schonfrist und Ausgangspunkte ueberstehen Save/Load");
	}

	void TestSaveMigrationV3()
	{
		sdv::WorldState W = sdv::CreateSliceWorld();
		W.Npcs[0].Pos = sdv::Vec3{1.0, 2.0, 3.0};
		// v3-Datei erzeugen: aktuelles Format auf v3-Felder kuerzen.
		std::string Text = sdv::SaveWorld(W), V3;
		size_t Pos = 0;
		while (Pos < Text.size())
		{
			size_t Nl = Text.find('\n', Pos);
			std::string L = Text.substr(Pos, Nl - Pos);
			Pos = Nl + 1;
			auto Cut = [&L](int Keep) { size_t P = 0; for (int I = 0; I < Keep; ++I) { P = L.find('\t', P) + 1; } L = L.substr(0, P - 1); };
			if (L.rfind("SDVSAVE", 0) == 0) { L = "SDVSAVE\t3"; }
			else if (L.rfind("PLAYER\t", 0) == 0) { Cut(10); }
			else if (L.rfind("NPC\t", 0) == 0) { Cut(14); }
			V3 += L + "\n";
		}
		sdv::WorldState Loaded;
		std::string Err;
		Check(sdv::LoadWorld(V3, Loaded, Err), "v3-Savegame wird migriert: " + Err);
		Check(Loaded.Npcs.size() == W.Npcs.size() && Loaded.Npcs[0].Home == Loaded.Npcs[0].Pos && Loaded.Player.ProtectedUntilTick == 0,
			"v3: Ausgangspunkt = Position, keine Schonfrist");
	}
}

int main()
{
	const std::vector<std::pair<std::string, std::function<void()>>> Tests = {
		{"CSV-Parser", TestCsv},
		{"Stufen-Parser", TestStageParser},
		{"Registerimport", TestRegistryImport},
		{"Canon-Regeln", TestCanonRules},
		{"Fehlerhafte Daten", TestRegistryRejectsBadData},
		{"Perspektivwechsel", TestPerspectiveKeepsState},
		{"NPC-Gedaechtnis + Persistenz", TestEncounterMemoryPersists},
		{"Fernereignis + Journal", TestRemoteEventAndJournal},
		{"Deterministische Fortsetzung", TestDeterministicResume},
		{"Lokale Region", TestLocalRegionNotRemoteSimulated},
		{"Savegame-Robustheit", TestSaveRejectsCorruptData},
		{"Welt gegen Register", TestWorldReferencesRegistry},
		{"Niederlage ohne Game Over", TestDefeatOutcomes},
		{"Taktische Uebersicht + Gefecht", TestTacticalSkirmish},
		{"Rueckzugsbefehl", TestRetreatOrder},
		{"Savegame-Migration v1", TestSaveMigrationV1},
		{"Savegame-Migration v2", TestSaveMigrationV2},
		{"Slice-Welt", TestSliceWorldDefinition},
		{"Angriff, Rivale, Erholung", TestAggressionAndRival},
		{"Verband", TestUseItem},
		{"Schaden -> Niederlage", TestDamageLeadsToDefeat},
		{"Gefecht aus NPC-Trupps", TestNpcDrivenSkirmish},
		{"Journaltexte", TestDescribeJournal},
		{"Positionen verlustfrei", TestPositionsExact},
		{"Gesamtablauf Vertical Slice", TestFullSliceFlow},
		{"Keine Niederlagen-Endlosschleife", TestNoDefeatLoop},
		{"Savegame-Migration v3", TestSaveMigrationV3},
	};
	for (const auto& T : Tests)
	{
		GCurrent = T.first;
		const int Before = GFailures;
		T.second();
		std::printf("%s %s\n", GFailures == Before ? "[OK]    " : "[FEHLER]", T.first.c_str());
	}
	std::printf("\n%d Pruefungen, %d fehlgeschlagen\n", GChecks, GFailures);
	return GFailures == 0 ? 0 : 1;
}
