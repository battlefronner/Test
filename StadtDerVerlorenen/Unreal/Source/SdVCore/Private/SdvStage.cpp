#include "Sdv/SdvStage.h"

#include <cstdlib>

namespace sdv
{
	namespace
	{
		// UTF-8-Byte-Folgen, damit die Quelldatei reines ASCII bleibt.
		const std::string StageEnDash = "\xE2\x80\x93"; // -
		const std::string StageEmDash = "\xE2\x80\x94"; // Geviertstrich

		std::string StageTrim(const std::string& S)
		{
			size_t Begin = 0;
			size_t End = S.size();
			while (Begin < End && (S[Begin] == ' ' || S[Begin] == '\t')) { ++Begin; }
			while (End > Begin && (S[End - 1] == ' ' || S[End - 1] == '\t')) { --End; }
			return S.substr(Begin, End - Begin);
		}

		bool StageContains(const std::string& Haystack, const char* Needle)
		{
			return Haystack.find(Needle) != std::string::npos;
		}

		bool StageIsDigit(char C) { return C >= '0' && C <= '9'; }

		// Liest eine Zahl ab Pos ("8", "8.8", "8,8"). Gibt false zurueck, wenn keine Ziffer vorliegt.
		bool StageReadNumber(const std::string& S, size_t& Pos, double& Out)
		{
			if (Pos >= S.size() || !StageIsDigit(S[Pos])) { return false; }
			std::string Digits;
			while (Pos < S.size() && StageIsDigit(S[Pos])) { Digits.push_back(S[Pos++]); }
			if (Pos + 1 < S.size() && (S[Pos] == '.' || S[Pos] == ',') && StageIsDigit(S[Pos + 1]))
			{
				Digits.push_back('.');
				++Pos;
				while (Pos < S.size() && StageIsDigit(S[Pos])) { Digits.push_back(S[Pos++]); }
			}
			char* EndPtr = nullptr;
			Out = std::strtod(Digits.c_str(), &EndPtr);
			return EndPtr != nullptr && *EndPtr == '\0';
		}

		// Erkennt einen Bindestrich/Halbgeviertstrich (mit optionalen Leerzeichen) ab Pos.
		bool StageReadDash(const std::string& S, size_t& Pos)
		{
			size_t P = Pos;
			while (P < S.size() && S[P] == ' ') { ++P; }
			if (S.compare(P, StageEnDash.size(), StageEnDash) == 0) { P += StageEnDash.size(); }
			else if (P < S.size() && S[P] == '-') { ++P; }
			else { return false; }
			while (P < S.size() && S[P] == ' ') { ++P; }
			Pos = P;
			return true;
		}
	}

	const char* ToString(EStageDomain Domain)
	{
		switch (Domain)
		{
		case EStageDomain::Kampf: return "Kampf";
		case EStageDomain::SozialeMacht: return "SozialeMacht";
		case EStageDomain::Unbekannt: return "Unbekannt";
		case EStageDomain::NichtAnwendbar: return "NichtAnwendbar";
		}
		return "?";
	}

	const char* ToString(EStageForm Form)
	{
		switch (Form)
		{
		case EStageForm::Exakt: return "Exakt";
		case EStageForm::Spanne: return "Spanne";
		case EStageForm::Keine: return "Keine";
		}
		return "?";
	}

	bool ParseStage(const std::string& Raw, StageValue& Out, std::string& OutError)
	{
		Out = StageValue();
		Out.Raw = Raw;
		const std::string S = StageTrim(Raw);

		if (S.empty())
		{
			OutError = "Stufe ist leer";
			return false;
		}
		if (S == StageEmDash || S == "-")
		{
			Out.Domain = EStageDomain::NichtAnwendbar;
			return true;
		}
		if (S.rfind("OFFEN", 0) == 0)
		{
			Out.Domain = EStageDomain::Unbekannt;
			Out.Note = S;
			return true;
		}

		size_t NumPos = 0;
		while (NumPos < S.size() && !StageIsDigit(S[NumPos])) { ++NumPos; }
		if (NumPos == S.size())
		{
			OutError = "Stufe ohne Zahl und ohne bekannte Sonderform: '" + Raw + "'";
			return false;
		}

		const std::string Prefix = StageTrim(S.substr(0, NumPos));
		size_t Pos = NumPos;
		double First = 0.0;
		if (!StageReadNumber(S, Pos, First))
		{
			OutError = "Stufe nicht lesbar: '" + Raw + "'";
			return false;
		}

		double Second = First;
		size_t AfterFirst = Pos;
		bool bRange = false;
		if (StageReadDash(S, Pos))
		{
			if (StageReadNumber(S, Pos, Second)) { bRange = true; }
			else { Pos = AfterFirst; }
		}

		const std::string Suffix = StageTrim(S.substr(Pos));
		Out.Domain = StageContains(S, "Macht") ? EStageDomain::SozialeMacht : EStageDomain::Kampf;
		Out.Form = bRange ? EStageForm::Spanne : EStageForm::Exakt;
		Out.Min = First;
		Out.Max = Second;
		Out.bApproximate = StageContains(Prefix, "~") || StageContains(Prefix, "ca.") || StageContains(Prefix, "etwa");
		Out.bConditional = StageContains(S, "je nach") || StageContains(S, "wenn n");
		Out.Note = Prefix.empty() ? Suffix : (Suffix.empty() ? Prefix : Prefix + " | " + Suffix);

		if (Out.Min > Out.Max)
		{
			OutError = "Stufen-Spanne absteigend: '" + Raw + "'";
			return false;
		}
		if (Out.Min < MinStage || Out.Max > MaxStage)
		{
			OutError = "Stufe ausserhalb 1..10: '" + Raw + "'";
			return false;
		}
		return true;
	}
}
