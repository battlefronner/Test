// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Spielfigur mit wechselbarer First-/Third-Person-Perspektive und Nahkampf.
// Perspektive, Leben, Inventar, Status und Position liegen im Kern-Weltzustand.
// Tastenbelegung ist ein technischer Platzhalter (Canon: Steuerung nicht entschieden).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "InputActionValue.h"
#include <string>
#include "SdVCharacter.generated.h"

class UCameraComponent;
class USpringArmComponent;
class UStaticMeshComponent;
class UInputAction;
class UInputMappingContext;
class ASdVGameMode;
class USdVWorldSubsystem;

UCLASS()
class SDVGAME_API ASdVCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	ASdVCharacter();

	UFUNCTION(BlueprintCallable, Category = "SdV") void TogglePerspective();
	// Uebernimmt Position und Perspektive aus dem Kern (nach Laden/Niederlage).
	void SyncFromCore();

	virtual void Tick(float DeltaSeconds) override;

	// Fuer das HUD
	bool bJournalOpen = false;
	bool bHelpOpen = false;
	std::string FocusNpcId;

protected:
	virtual void BeginPlay() override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

private:
	USdVWorldSubsystem* Sub() const;
	ASdVGameMode* Mode() const;
	void ApplyPerspective(bool bFirstPerson);
	void BuildInput();
	void UpdateFocus();

	void Move(const FInputActionValue& Value);
	void Look(const FInputActionValue& Value);
	void Attack();
	void Interact();
	void Bandage();
	void ToggleJournal() { bJournalOpen = !bJournalOpen; }
	void ToggleHelp() { bHelpOpen = !bHelpOpen; }
	void ToggleTactical();
	void Order1();
	void Order2();
	void Order3();
	void Order4();
	void QuickSave();
	void QuickLoad();

	float NextAttackTime = 0.f;
	float NextRegionCheck = 0.f;

	UPROPERTY(VisibleAnywhere) TObjectPtr<USpringArmComponent> ThirdPersonBoom;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> ThirdPersonCamera;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> FirstPersonCamera;
	// Platzhalterkoerper, bis ein echtes Charaktermodell existiert.
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> PlaceholderBody;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> PlaceholderWeapon;

	UPROPERTY() TObjectPtr<UInputMappingContext> MappingContext;
	UPROPERTY() TArray<TObjectPtr<UInputAction>> Actions;
};
