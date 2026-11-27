// Stadt der Verlorenen - engine-unabhaengiger Kern.
// Diese Dateien sind reines C++20 ohne Exceptions/RTTI, damit sie sowohl im
// UE5-Modul "SdVCore" als auch im CMake-Testbuild unveraendert kompilieren.
#pragma once

#include "Sdv/SdvApi.h"

#include <string>
#include <vector>

namespace sdv
{
	using CsvRow = std::vector<std::string>;

	struct CsvTable
	{
		CsvRow Header;
		std::vector<CsvRow> Rows;

		// Index der Spalte oder -1.
		SDV_API int Column(const std::string& Name) const;
	};

	// Liest CSV-Text (UTF-8, optionales BOM, CRLF/LF, RFC-4180-Anfuehrungszeichen).
	// Jede Datenzeile muss genau so viele Felder wie die Kopfzeile haben.
	// Gibt false zurueck und setzt OutError, wenn das nicht der Fall ist.
	SDV_API bool ParseCsv(const std::string& Text, char Delimiter, CsvTable& OutTable, std::string& OutError);

	// Quotiert ein Feld fuer CSV-Ausgabe (immer in Anfuehrungszeichen).
	SDV_API std::string CsvQuote(const std::string& Value);
}
