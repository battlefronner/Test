// UNGETESTET – kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Spielfigur mit wechselbarer First-/Third-Person-Perspektive.
// Die Perspektive ist Teil des Kern-Weltzustands, damit sie mitgespeichert wird.
// Tastenbelegung ist ein technischer Platzhalter (Canon: Steuerung nicht entschieden).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameModeBase.h"
#include "InputActionValue.h"
#include "SdVCharacter.generated.h"

class UCameraComponent;
class USpringArmComponent;
class UStaticMeshComponent;
class UInputAction;
class UInputMappingContext;

UCLASS()
class SDVGAME_API ASdVCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	ASdVCharacter();

	UFUNCTION(BlueprintCallable, Category = "SdV") void TogglePerspective();

protected:
	virtual void BeginPlay() override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

private:
	void ApplyPerspective(bool bFirstPerson);
	void BuildInput();
	void Move(const FInputActionValue& Value);
	void Look(const FInputActionValue& Value);
	void QuickSave();
	void QuickLoad();
	void ToggleTacticalView();

	UPROPERTY(VisibleAnywhere) TObjectPtr<USpringArmComponent> ThirdPersonBoom;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> ThirdPersonCamera;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> FirstPersonCamera;
	// Platzhalterkoerper, bis ein echtes Charaktermodell existiert.
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> PlaceholderBody;

	UPROPERTY() TObjectPtr<UInputMappingContext> MappingContext;
	UPROPERTY() TObjectPtr<UInputAction> MoveAction;
	UPROPERTY() TObjectPtr<UInputAction> LookAction;
	UPROPERTY() TObjectPtr<UInputAction> JumpAction;
	UPROPERTY() TObjectPtr<UInputAction> PerspectiveAction;
	UPROPERTY() TObjectPtr<UInputAction> QuickSaveAction;
	UPROPERTY() TObjectPtr<UInputAction> QuickLoadAction;
	UPROPERTY() TObjectPtr<UInputAction> TacticalAction;
};

UCLASS()
class SDVGAME_API ASdVGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ASdVGameMode();
};
