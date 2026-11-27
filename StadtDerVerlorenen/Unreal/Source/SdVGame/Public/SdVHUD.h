// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Bildschirmanzeige per Canvas (keine UMG-Assets noetig): Zustand, Ziel, Hinweise,
// Journal (nur bekanntes Wissen), taktische Uebersicht und Steuerungshilfe.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "SdVHUD.generated.h"

UCLASS()
class SDVGAME_API ASdVHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;

private:
	void Line(const FString& Text, float X, float& Y, const FLinearColor& Color = FLinearColor(0.85f, 0.82f, 0.76f), float Scale = 1.f);
	void Panel(float X, float Y, float W, float H);
};
