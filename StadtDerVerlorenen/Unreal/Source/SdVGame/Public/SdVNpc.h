// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Sichtbarer NPC. Identitaet, Fraktion, Feindseligkeit, Kampfunfaehigkeit und Trupp
// liegen im Kern (NpcRecord); der Actor liest sie jedes Frame und meldet Ereignisse zurueck.
// Lebenspunkte, Schaden, Tempo und Reichweiten sind PLATZHALTER (Canon: Stufen != Werte).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include <string>
#include "SdVNpc.generated.h"

class UStaticMeshComponent;
class USdVWorldSubsystem;

UCLASS()
class SDVGAME_API ASdVNpc : public ACharacter
{
	GENERATED_BODY()

public:
	ASdVNpc();

	void InitFromRecord(const std::string& InNpcId);
	const std::string& GetNpcId() const { return NpcId; }
	bool IsDown() const { return bDown; }

	// Treffer durch Spieler oder anderen NPC.
	void ReceiveHit(int32 Damage, AActor* Source, bool bByPlayer);

	virtual void Tick(float DeltaSeconds) override;

private:
	USdVWorldSubsystem* Sub() const;
	void ApplyDown(bool bNowDown);
	void FlashHit();
	AActor* ChooseTarget();
	void MoveTowards(const FVector& Target, float StopDistance);
	void TryAttack(AActor* Target);

	std::string NpcId;
	std::string FactionId;
	FVector Home = FVector::ZeroVector;
	FVector Goal = FVector::ZeroVector;
	float GoalStop = 150.f;
	FLinearColor BaseColor = FLinearColor::Gray;

	int32 MaxHits = 3;
	int32 HitsLeft = 3;
	int32 AttackDamage = 10;
	float AggroRange = 2500.f;
	float AttackCooldown = 1.3f;
	float NextAttackTime = 0.f;
	float FlashUntil = 0.f;
	bool bDown = false;

	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Body;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Head;
};
