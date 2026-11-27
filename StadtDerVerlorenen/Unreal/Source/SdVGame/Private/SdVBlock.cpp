// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVBlock.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

ASdVBlock::ASdVBlock()
{
	PrimaryActorTick.bCanEverTick = false;
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	Mesh->SetMobility(EComponentMobility::Movable);
	RootComponent = Mesh;
}

void ASdVBlock::Tint(UStaticMeshComponent* Comp, const FLinearColor& Color)
{
	if (Comp == nullptr) { return; }
	UMaterialInterface* Base = Comp->GetMaterial(0);
	if (Base == nullptr) { return; }
	UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, Comp);
	// Die Engine-Vorlage "BasicShapeMaterial" besitzt den Parameter "Color".
	// Fehlt er (andere Engine-Version), bleibt die Form einfach grau.
	Mid->SetVectorParameterValue(TEXT("Color"), Color);
	Comp->SetMaterial(0, Mid);
}

void ASdVBlock::Setup(UStaticMesh* InMesh, const FVector& SizeCm, const FLinearColor& Color, bool bCollision)
{
	if (InMesh == nullptr) { return; }
	Mesh->SetStaticMesh(InMesh);
	// Die Grundformen der Engine sind 100 cm gross.
	Mesh->SetWorldScale3D(SizeCm / 100.f);
	Mesh->SetCollisionProfileName(bCollision ? TEXT("BlockAll") : TEXT("NoCollision"));
	Tint(Mesh, Color);
}
