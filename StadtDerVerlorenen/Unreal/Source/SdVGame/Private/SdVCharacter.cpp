// UNGETESTET – kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVCharacter.h"

#include "SdVWorldSubsystem.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "Engine/GameInstance.h"
#include "Engine/LocalPlayer.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "InputModifiers.h"
#include "UObject/ConstructorHelpers.h"

namespace
{
	const TCHAR* const SdVQuickSlot = TEXT("Schnellspeicher");
}

ASdVCharacter::ASdVCharacter()
{
	GetCapsuleComponent()->InitCapsuleSize(34.f, 88.f);

	ThirdPersonBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("ThirdPersonBoom"));
	ThirdPersonBoom->SetupAttachment(RootComponent);
	ThirdPersonBoom->TargetArmLength = 320.f;
	ThirdPersonBoom->SocketOffset = FVector(0.f, 40.f, 60.f);
	ThirdPersonBoom->bUsePawnControlRotation = true;

	ThirdPersonCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("ThirdPersonCamera"));
	ThirdPersonCamera->SetupAttachment(ThirdPersonBoom, USpringArmComponent::SocketName);
	ThirdPersonCamera->bUsePawnControlRotation = false;

	FirstPersonCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FirstPersonCamera"));
	FirstPersonCamera->SetupAttachment(GetCapsuleComponent());
	FirstPersonCamera->SetRelativeLocation(FVector(10.f, 0.f, 64.f));
	FirstPersonCamera->bUsePawnControlRotation = true;

	PlaceholderBody = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("PlaceholderBody"));
	PlaceholderBody->SetupAttachment(GetCapsuleComponent());
	PlaceholderBody->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	PlaceholderBody->SetRelativeScale3D(FVector(0.68f, 0.68f, 1.76f));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cylinder(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	if (Cylinder.Succeeded())
	{
		PlaceholderBody->SetStaticMesh(Cylinder.Object);
		PlaceholderBody->SetRelativeLocation(FVector(0.f, 0.f, -88.f));
	}
}

void ASdVCharacter::BeginPlay()
{
	Super::BeginPlay();
	const USdVWorldSubsystem* Sub = GetGameInstance() ? GetGameInstance()->GetSubsystem<USdVWorldSubsystem>() : nullptr;
	ApplyPerspective(Sub != nullptr && Sub->IsFirstPerson());
}

void ASdVCharacter::ApplyPerspective(bool bFirstPerson)
{
	FirstPersonCamera->SetActive(bFirstPerson);
	ThirdPersonCamera->SetActive(!bFirstPerson);
	PlaceholderBody->SetOwnerNoSee(bFirstPerson);
	bUseControllerRotationYaw = bFirstPerson;
	GetCharacterMovement()->bOrientRotationToMovement = !bFirstPerson;
}

void ASdVCharacter::TogglePerspective()
{
	USdVWorldSubsystem* Sub = GetGameInstance() ? GetGameInstance()->GetSubsystem<USdVWorldSubsystem>() : nullptr;
	if (Sub == nullptr) { return; }
	Sub->TogglePerspective(); // Zustand liegt im Kern, nicht im Actor
	ApplyPerspective(Sub->IsFirstPerson());
}

void ASdVCharacter::QuickSave()
{
	if (USdVWorldSubsystem* Sub = GetGameInstance()->GetSubsystem<USdVWorldSubsystem>()) { Sub->SaveToSlot(SdVQuickSlot); }
}

void ASdVCharacter::QuickLoad()
{
	USdVWorldSubsystem* Sub = GetGameInstance()->GetSubsystem<USdVWorldSubsystem>();
	if (Sub != nullptr && Sub->LoadFromSlot(SdVQuickSlot)) { ApplyPerspective(Sub->IsFirstPerson()); }
}

void ASdVCharacter::ToggleTacticalView()
{
	// Anzeige der Uebersicht (UI) folgt; hier nur Zustandswechsel im Kern.
	if (USdVWorldSubsystem* Sub = GetGameInstance()->GetSubsystem<USdVWorldSubsystem>()) { Sub->ToggleTacticalView(); }
}

void ASdVCharacter::BuildInput()
{
	// Eingaben zur Laufzeit erzeugt, damit kein Editor-Asset noetig ist. Belegung = Platzhalter.
	auto MakeAction = [this](EInputActionValueType Type)
	{
		UInputAction* Action = NewObject<UInputAction>(this);
		Action->ValueType = Type;
		return Action;
	};
	MoveAction = MakeAction(EInputActionValueType::Axis2D);
	LookAction = MakeAction(EInputActionValueType::Axis2D);
	JumpAction = MakeAction(EInputActionValueType::Boolean);
	PerspectiveAction = MakeAction(EInputActionValueType::Boolean);
	QuickSaveAction = MakeAction(EInputActionValueType::Boolean);
	QuickLoadAction = MakeAction(EInputActionValueType::Boolean);
	TacticalAction = MakeAction(EInputActionValueType::Boolean);

	MappingContext = NewObject<UInputMappingContext>(this);
	MappingContext->MapKey(MoveAction, EKeys::D);
	MappingContext->MapKey(MoveAction, EKeys::A).Modifiers.Add(NewObject<UInputModifierNegate>(this));
	MappingContext->MapKey(MoveAction, EKeys::W).Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(this));
	FEnhancedActionKeyMapping& Back = MappingContext->MapKey(MoveAction, EKeys::S);
	Back.Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(this));
	Back.Modifiers.Add(NewObject<UInputModifierNegate>(this));
	MappingContext->MapKey(LookAction, EKeys::Mouse2D);
	MappingContext->MapKey(JumpAction, EKeys::SpaceBar);
	MappingContext->MapKey(PerspectiveAction, EKeys::V);
	MappingContext->MapKey(QuickSaveAction, EKeys::F5);
	MappingContext->MapKey(QuickLoadAction, EKeys::F9);
	MappingContext->MapKey(TacticalAction, EKeys::T);
}

void ASdVCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
	BuildInput();

	if (const APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		if (UEnhancedInputLocalPlayerSubsystem* InputSub = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(PC->GetLocalPlayer()))
		{
			InputSub->AddMappingContext(MappingContext, 0);
		}
	}

	UEnhancedInputComponent* Input = Cast<UEnhancedInputComponent>(PlayerInputComponent);
	if (Input == nullptr) { return; }
	Input->BindAction(MoveAction, ETriggerEvent::Triggered, this, &ASdVCharacter::Move);
	Input->BindAction(LookAction, ETriggerEvent::Triggered, this, &ASdVCharacter::Look);
	Input->BindAction(JumpAction, ETriggerEvent::Started, this, &ACharacter::Jump);
	Input->BindAction(JumpAction, ETriggerEvent::Completed, this, &ACharacter::StopJumping);
	Input->BindAction(PerspectiveAction, ETriggerEvent::Started, this, &ASdVCharacter::TogglePerspective);
	Input->BindAction(QuickSaveAction, ETriggerEvent::Started, this, &ASdVCharacter::QuickSave);
	Input->BindAction(QuickLoadAction, ETriggerEvent::Started, this, &ASdVCharacter::QuickLoad);
	Input->BindAction(TacticalAction, ETriggerEvent::Started, this, &ASdVCharacter::ToggleTacticalView);
}

void ASdVCharacter::Move(const FInputActionValue& Value)
{
	const FVector2D Axis = Value.Get<FVector2D>();
	if (Controller == nullptr) { return; }
	const FRotator Yaw(0.f, Controller->GetControlRotation().Yaw, 0.f);
	AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::X), Axis.Y);
	AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::Y), Axis.X);
}

void ASdVCharacter::Look(const FInputActionValue& Value)
{
	const FVector2D Axis = Value.Get<FVector2D>();
	AddControllerYawInput(Axis.X);
	AddControllerPitchInput(-Axis.Y);
}

ASdVGameMode::ASdVGameMode()
{
	DefaultPawnClass = ASdVCharacter::StaticClass();
}
