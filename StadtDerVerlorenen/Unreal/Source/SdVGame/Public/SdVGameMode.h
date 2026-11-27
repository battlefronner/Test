// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Baut den Vertical Slice komplett aus Code auf (keine Editor-Assets noetig),
// treibt die Weltsimulation an und verbindet Spieleraktionen mit dem Kern.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "SdVGameMode.generated.h"

class AController;
class ASdVBlock;
class ASdVNpc;
class UStaticMesh;
class USdVWorldSubsystem;

UCLASS()
class SDVGAME_API ASdVGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ASdVGameMode();
	virtual void StartPlay() override;
	// Die leere Startkarte hat keinen PlayerStart: Spieler erscheint an der Position aus dem Kern.
	virtual void RestartPlayer(AController* NewPlayer) override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	// --- vom Spieler/NPC ausgeloest ---
	void DamagePlayer(int32 Amount, ASdVNpc* Attacker);
	void UpdatePlayerRegion(const FVector& Location);
	void TryEscape();
	void ToggleTacticalView();
	void IssueOrderKey(int32 Key);   // 1..4
	void UseBandage();
	void QuickSave();
	void QuickLoad();

	// --- fuer das HUD ---
	FString BigMessage;
	double BigMessageUntil = 0.0;

private:
	USdVWorldSubsystem* Sub() const;
	void BuildStaticWorld();
	void SpawnLights();
	void SpawnNpcs();
	void RebuildDynamic();
	void SyncActorsToCore();
	void WorldTick();
	void ShowBig(const FString& Text, float Seconds = 4.f);
	void SetTacticalTime(bool bTactical);

	ASdVBlock* Block(UStaticMesh* Mesh, const FVector& Center, const FVector& Size, const FLinearColor& Color,
		float Yaw = 0.f, bool bCollision = true);
	void PointLight(const FVector& Location, const FLinearColor& Color, float Intensity, float Radius);

	UPROPERTY() TObjectPtr<UStaticMesh> CubeMesh;
	UPROPERTY() TObjectPtr<UStaticMesh> CylinderMesh;
	UPROPERTY() TObjectPtr<UStaticMesh> ConeMesh;

	FTimerHandle WorldTimer;
	int32 KnownJournalCount = 0;
	bool bBattleWasActive = false;
	bool bRebuildPending = false;
	float LastFps = 60.f;
};
