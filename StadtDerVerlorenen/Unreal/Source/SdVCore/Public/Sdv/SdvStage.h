#pragma once

#include "Sdv/SdvApi.h"

#include <string>

namespace sdv
{
	// Worauf sich ein Stufenwert im Register bezieht.
	// Soziale Macht ist ausdruecklich KEINE Kampfstufe (Canon-Hinweis Muenzherr/Schwarzhaendler).
	enum class EStageDomain
	{
		Kampf,
		SozialeMacht,
		Unbekannt,       // z. B. "OFFEN - nicht im neuen Bestiarium"
		NichtAnwendbar   // Gedankenstrich (Flora/Fauna)
	};

	enum class EStageForm
	{
		Exakt,
		Spanne,
		Keine
	};

	// Quelltreue Abbildung des Feldes "stufe". Raw wird nie veraendert.
	// Min/Max sind nur eine maschinenlesbare Lesart; sie ersetzen den Text nicht.
	struct StageValue
	{
		std::string Raw;
		EStageDomain Domain = EStageDomain::Unbekannt;
		EStageForm Form = EStageForm::Keine;
		double Min = 0.0;
		double Max = 0.0;
		bool bApproximate = false;  // "ca.", "etwa", "~"
		bool bConditional = false;  // "je nach ...", "wenn noetig"
		std::string Note;           // verbleibender Originaltext ausserhalb der Zahl(en), unveraendert

		bool HasCombatValue() const { return Domain == EStageDomain::Kampf && Form != EStageForm::Keine; }
	};

	SDV_API const char* ToString(EStageDomain Domain);
	SDV_API const char* ToString(EStageForm Form);

	// Zulaessiger Wertebereich der Register-Stufen.
	constexpr double MinStage = 1.0;
	constexpr double MaxStage = 10.0;

	SDV_API bool ParseStage(const std::string& Raw, StageValue& Out, std::string& OutError);
}
