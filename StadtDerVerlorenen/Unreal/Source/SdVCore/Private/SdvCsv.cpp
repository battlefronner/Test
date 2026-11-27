#include "Sdv/SdvCsv.h"

namespace sdv
{
	int CsvTable::Column(const std::string& Name) const
	{
		for (size_t Index = 0; Index < Header.size(); ++Index)
		{
			if (Header[Index] == Name)
			{
				return static_cast<int>(Index);
			}
		}
		return -1;
	}

	bool ParseCsv(const std::string& Text, char Delimiter, CsvTable& OutTable, std::string& OutError)
	{
		OutTable = CsvTable();
		size_t Pos = 0;
		if (Text.size() >= 3 && static_cast<unsigned char>(Text[0]) == 0xEF &&
			static_cast<unsigned char>(Text[1]) == 0xBB && static_cast<unsigned char>(Text[2]) == 0xBF)
		{
			Pos = 3;
		}

		std::vector<CsvRow> AllRows;
		CsvRow Row;
		std::string Field;
		bool bInQuotes = false;
		bool bRowHasContent = false;
		size_t Line = 1;

		auto EndField = [&]() { Row.push_back(Field); Field.clear(); };
		auto EndRow = [&]()
		{
			EndField();
			if (bRowHasContent)
			{
				AllRows.push_back(Row);
			}
			Row.clear();
			bRowHasContent = false;
		};

		for (; Pos < Text.size(); ++Pos)
		{
			const char C = Text[Pos];
			if (bInQuotes)
			{
				if (C == '"')
				{
					if (Pos + 1 < Text.size() && Text[Pos + 1] == '"')
					{
						Field.push_back('"');
						++Pos;
					}
					else
					{
						bInQuotes = false;
					}
				}
				else
				{
					if (C == '\n') { ++Line; }
					Field.push_back(C);
				}
				continue;
			}

			if (C == '"')
			{
				bInQuotes = true;
				bRowHasContent = true;
			}
			else if (C == Delimiter)
			{
				EndField();
				bRowHasContent = true;
			}
			else if (C == '\r')
			{
				// CR wird nur als Teil von CRLF erwartet; ignorieren.
			}
			else if (C == '\n')
			{
				EndRow();
				++Line;
			}
			else
			{
				Field.push_back(C);
				bRowHasContent = true;
			}
		}

		if (bInQuotes)
		{
			OutError = "CSV: nicht geschlossenes Anfuehrungszeichen (ab Zeile " + std::to_string(Line) + ")";
			return false;
		}
		if (bRowHasContent || !Field.empty())
		{
			EndRow();
		}

		if (AllRows.empty())
		{
			OutError = "CSV: keine Kopfzeile";
			return false;
		}

		OutTable.Header = AllRows.front();
		for (size_t Index = 1; Index < AllRows.size(); ++Index)
		{
			if (AllRows[Index].size() != OutTable.Header.size())
			{
				OutError = "CSV: Datenzeile " + std::to_string(Index) + " hat " + std::to_string(AllRows[Index].size()) +
					" Felder, erwartet " + std::to_string(OutTable.Header.size());
				return false;
			}
			OutTable.Rows.push_back(AllRows[Index]);
		}
		return true;
	}

	std::string CsvQuote(const std::string& Value)
	{
		std::string Out = "\"";
		for (const char C : Value)
		{
			if (C == '"') { Out += "\"\""; }
			else { Out.push_back(C); }
		}
		Out.push_back('"');
		return Out;
	}
}
