// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Zeilenstruktur fuer den DataTable-Import der Datei, die
//   sdv_tool export-datatable Data <Ausgabe.csv>
// erzeugt. Die Spaltennamen dort muessen exakt diesen Property-Namen entsprechen.
#pragma once

#include "CoreMinimal.h"
#include "Engine/DataTable.h"
#include "SdVEntityRow.generated.h"

UENUM(BlueprintType)
enum class ESdVStageDomain : uint8
{
	Kampf,
	SozialeMacht,
	Unbekannt,
	NichtAnwendbar
};

UENUM(BlueprintType)
enum class ESdVStageForm : uint8
{
	Exakt,
	Spanne,
	Keine
};

USTRUCT(BlueprintType)
struct FSdVEntityRow : public FTableRowBase
{
	GENERATED_BODY()

	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString FactionId;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString DisplayName;
	// Quelltreuer Stufentext - massgeblich. Min/Max sind nur eine Lesart.
	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString StageRaw;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) ESdVStageDomain StageDomain = ESdVStageDomain::Unbekannt;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) ESdVStageForm StageForm = ESdVStageForm::Keine;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) float StageMin = 0.f;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) float StageMax = 0.f;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) bool bStageApproximate = false;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) bool bStageConditional = false;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString StageNote;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) bool bIsOriginalBestand = false;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) bool bIsOptional = false;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString CanonStatusEffective;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString FactionRole;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) FString Description;
	UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 SourceRow = 0;
};
