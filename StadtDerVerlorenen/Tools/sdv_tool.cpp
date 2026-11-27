// sdv_tool – Validierung und Export der Canon-Daten.
//   sdv_tool validate        <DataDir>
//   sdv_tool export-datatable <DataDir> <Ausgabe.csv>
//   sdv_tool write-lock      <DataDir> <Ausgabe.csv>
#include "Sdv/SdvRegistry.h"

#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>

namespace
{
	bool ReadFileText(const std::string& Path, std::string& Out)
	{
		std::ifstream In(Path, std::ios::binary);
		if (!In) { return false; }
		std::ostringstream Ss;
		Ss << In.rdbuf();
		Out = Ss.str();
		return true;
	}

	bool WriteFileText(const std::string& Path, const std::string& Text)
	{
		std::ofstream Out(Path, std::ios::binary);
		if (!Out) { return false; }
		Out << Text;
		return static_cast<bool>(Out);
	}
}

int main(int Argc, char** Argv)
{
	if (Argc < 3)
	{
		std::fprintf(stderr, "Aufruf: sdv_tool validate|export-datatable|write-lock <DataDir> [Ausgabe]\n");
		return 2;
	}
	const std::string Cmd = Argv[1];
	const std::string Dir = Argv[2];

	sdv::RegistryInputs In;
	if (!ReadFileText(Dir + "/fraktionen.csv", In.FactionsCsv) ||
		!ReadFileText(Dir + "/Canon/01_PRODUKTIONSREGISTER_279_QUELLTREU.csv", In.RegisterCsv) ||
		!ReadFileText(Dir + "/canon_entscheidungen.csv", In.DecisionsCsv) ||
		!ReadFileText(Dir + "/Canon/Bestiarium_2_0_ABLEHNUNGEN_UND_OFFENE.csv", In.RejectionsCsv))
	{
		std::fprintf(stderr, "Datendateien in %s nicht lesbar\n", Dir.c_str());
		return 2;
	}

	sdv::LoadReport Report;
	const sdv::Registry Reg = sdv::LoadRegistry(In, Report);
	for (const std::string& N : Report.Notes) { std::printf("HINWEIS: %s\n", N.c_str()); }
	for (const std::string& E : Report.Errors) { std::fprintf(stderr, "FEHLER: %s\n", E.c_str()); }
	std::printf("Fraktionen: %zu, Gruppen ohne Fraktion: %zu, Registerpositionen: %zu, Fehler: %zu\n",
		Reg.CountFactions(sdv::EFactionType::Fraktion), Reg.CountFactions(sdv::EFactionType::GruppeOhneFraktion),
		Reg.Entities.size(), Report.Errors.size());
	if (!Report.Ok()) { return 1; }

	if (Cmd == "validate") { return 0; }
	if (Argc < 4) { std::fprintf(stderr, "Ausgabedatei fehlt\n"); return 2; }
	const std::string Text = Cmd == "export-datatable" ? sdv::ExportUnrealDataTableCsv(Reg)
		: Cmd == "write-lock" ? sdv::ExportIdLock(Reg) : std::string();
	if (Text.empty()) { std::fprintf(stderr, "Unbekannter Befehl %s\n", Cmd.c_str()); return 2; }
	if (!WriteFileText(Argv[3], Text)) { std::fprintf(stderr, "Schreiben fehlgeschlagen: %s\n", Argv[3]); return 1; }
	std::printf("Geschrieben: %s\n", Argv[3]);
	return 0;
}
