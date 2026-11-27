// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Platzhaltergeometrie (Grundformen der Engine, eingefaerbt). Kein finales Art-Asset.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "SdVBlock.generated.h"

class UStaticMeshComponent;
class UStaticMesh;

UCLASS()
class SDVGAME_API ASdVBlock : public AActor
{
	GENERATED_BODY()

public:
	ASdVBlock();

	// Setzt Form, Groesse in cm und Farbe.
	void Setup(UStaticMesh* Mesh, const FVector& SizeCm, const FLinearColor& Color, bool bCollision = true);

	// Faerbt eine Komponente mit der Grundform-Materialvorlage ein.
	static void Tint(UStaticMeshComponent* Comp, const FLinearColor& Color);

private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};
