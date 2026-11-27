// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVCharacter.h"

#include "SdVBlock.h"
#include "SdVGameMode.h"
#include "SdVNpc.h"
#include "SdVWorldSubsystem.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "Engine/GameInstance.h"
#include "Engine/LocalPlayer.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "InputModifiers.h"
#include "UObject/ConstructorHelpers.h"

ASdVCharacter::ASdVCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	GetCapsuleComponent()->InitCapsuleSize(34.f, 88.f);
	GetCharacterMovement()->MaxWalkSpeed = 600.f;
	GetCharacterMovement()->RotationRate = FRotator(0.f, 720.f, 0.f);

	ThirdPersonBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("ThirdPersonBoom"));
	ThirdPersonBoom->SetupAttachment(RootComponent);
	ThirdPersonBoom->TargetArmLength = 320.f;
	ThirdPersonBoom->SocketOffset = FVector(0.f, 45.f, 70.f);
	ThirdPersonBoom->bUsePawnControlRotation = true;

	ThirdPersonCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("ThirdPersonCamera"));
	ThirdPersonCamera->SetupAttachment(ThirdPersonBoom, USpringArmComponent::SocketName);
	ThirdPersonCamera->bUsePawnControlRotation = false;

	FirstPersonCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FirstPersonCamera"));
	FirstPersonCamera->SetupAttachment(GetCapsuleComponent());
	FirstPersonCamera->SetRelativeLocation(FVector(12.f, 0.f, 64.f));
	FirstPersonCamera->bUsePawnControlRotation = true;

	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cylinder(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));

	PlaceholderBody = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("PlaceholderBody"));
	PlaceholderBody->SetupAttachment(GetCapsuleComponent());
	PlaceholderBody->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	PlaceholderBody->SetRelativeScale3D(FVector(0.6f, 0.6f, 1.76f));
	PlaceholderBody->SetRelativeLocation(FVector(0.f, 0.f, 0.f));
	if (Cylinder.Succeeded()) { PlaceholderBody->SetStaticMesh(Cylinder.Object); }

	// Platzhalterwaffe, im First Person an der Kamera sichtbar.
	PlaceholderWeapon = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("PlaceholderWeapon"));
	PlaceholderWeapon->SetupAttachment(FirstPersonCamera);
	PlaceholderWeapon->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	PlaceholderWeapon->SetRelativeLocation(FVector(45.f, 22.f, -22.f));
	PlaceholderWeapon->SetRelativeRotation(FRotator(70.f, 0.f, 0.f));
	PlaceholderWeapon->SetRelativeScale3D(FVector(0.04f, 0.04f, 0.8f));
	if (Cube.Succeeded()) { PlaceholderWeapon->SetStaticMesh(Cube.Object); }
}

USdVWorldSubsystem* ASdVCharacter::Sub() const
{
	const UGameInstance* GI = GetGameInstance();
	return GI != nullptr ? GI->GetSubsystem<USdVWorldSubsystem>() : nullptr;
}

ASdVGameMode* ASdVCharacter::Mode() const
{
	return GetWorld() != nullptr ? GetWorld()->GetAuthGameMode<ASdVGameMode>() : nullptr;
}

void ASdVCharacter::BeginPlay()
{
	Super::BeginPlay();
	ASdVBlock::Tint(PlaceholderBody, FLinearColor(0.12f, 0.14f, 0.18f));
	ASdVBlock::Tint(PlaceholderWeapon, FLinearColor(0.5f, 0.5f, 0.52f));
	SyncFromCore();
	if (APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		PC->SetInputMode(FInputModeGameOnly());
		PC->bShowMouseCursor = false;
	}
}

void ASdVCharacter::SyncFromCore()
{
	const USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	const sdv::Vec3& P = S->GetWorldState().Player.Pos;
	SetActorLocation(FVector(P.X, P.Y, P.Z), false, nullptr, ETeleportType::TeleportPhysics);
	GetCharacterMovement()->StopMovementImmediately();
	ApplyPerspective(S->IsFirstPerson());
}

void ASdVCharacter::ApplyPerspective(bool bFirstPerson)
{
	FirstPersonCamera->SetActive(bFirstPerson);
	ThirdPersonCamera->SetActive(!bFirstPerson);
	PlaceholderBody->SetOwnerNoSee(bFirstPerson);
	PlaceholderWeapon->SetVisibility(bFirstPerson);
	bUseControllerRotationYaw = bFirstPerson;
	GetCharacterMovement()->bOrientRotationToMovement = !bFirstPerson;
}

void ASdVCharacter::TogglePerspective()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	S->TogglePerspective(); // Zustand liegt im Kern, nicht im Actor
	ApplyPerspective(S->IsFirstPerson());
}

void ASdVCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	// Verwundung wirkt ueber den Kampf hinaus (Platzhalter: langsamer).
	GetCharacterMovement()->MaxWalkSpeed = S->GetWorldState().Player.bWounded ? 380.f : 600.f;

	const float Now = GetWorld()->GetTimeSeconds();
	if (Now >= NextRegionCheck)
	{
		NextRegionCheck = Now + 0.5f;
		if (ASdVGameMode* M = Mode()) { M->UpdatePlayerRegion(GetActorLocation()); }
	}
	UpdateFocus();
}

void ASdVCharacter::UpdateFocus()
{
	FocusNpcId.clear();
	const APlayerController* PC = Cast<APlayerController>(GetController());
	if (PC == nullptr) { return; }
	FVector ViewLoc;
	FRotator ViewRot;
	PC->GetPlayerViewPoint(ViewLoc, ViewRot);
	FHitResult Hit;
	FCollisionQueryParams Params;
	Params.AddIgnoredActor(this);
	if (GetWorld()->LineTraceSingleByChannel(Hit, ViewLoc, ViewLoc + ViewRot.Vector() * 1500.f, ECC_Pawn, Params))
	{
		if (const ASdVNpc* Npc = Cast<ASdVNpc>(Hit.GetActor())) { FocusNpcId = Npc->GetNpcId(); }
	}
}

void ASdVCharacter::Attack()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr || S->IsPlayerCaptive() || S->IsTacticalViewOpen()) { return; }
	const float Now = GetWorld()->GetTimeSeconds();
	if (Now < NextAttackTime) { return; }
	NextAttackTime = Now + 0.45f;

	// Kurzer Hieb nach vorn (Platzhalter-Nahkampf).
	const FVector Forward = FRotator(0.f, GetControlRotation().Yaw, 0.f).Vector();
	if (!bUseControllerRotationYaw) { SetActorRotation(FRotator(0.f, GetControlRotation().Yaw, 0.f)); }
	ASdVNpc* Best = nullptr;
	float BestDist = 260.f;
	for (TActorIterator<ASdVNpc> It(GetWorld()); It; ++It)
	{
		if (It->IsDown()) { continue; }
		const FVector To = It->GetActorLocation() - GetActorLocation();
		const float D = To.Size2D();
		if (D < BestDist && FVector::DotProduct(To.GetSafeNormal2D(), Forward) > 0.3f) { BestDist = D; Best = *It; }
	}
	if (Best != nullptr) { Best->ReceiveHit(1, this, true); }
}

void ASdVCharacter::Interact()
{
	if (ASdVGameMode* M = Mode()) { M->TryEscape(); }
}

void ASdVCharacter::Bandage()
{
	if (ASdVGameMode* M = Mode()) { M->UseBandage(); }
}

void ASdVCharacter::ToggleTactical()
{
	if (ASdVGameMode* M = Mode()) { M->ToggleTacticalView(); }
}

void ASdVCharacter::Order1() { if (ASdVGameMode* M = Mode()) { M->IssueOrderKey(1); } }
void ASdVCharacter::Order2() { if (ASdVGameMode* M = Mode()) { M->IssueOrderKey(2); } }
void ASdVCharacter::Order3() { if (ASdVGameMode* M = Mode()) { M->IssueOrderKey(3); } }
void ASdVCharacter::Order4() { if (ASdVGameMode* M = Mode()) { M->IssueOrderKey(4); } }
void ASdVCharacter::QuickSave() { if (ASdVGameMode* M = Mode()) { M->QuickSave(); } }
void ASdVCharacter::QuickLoad() { if (ASdVGameMode* M = Mode()) { M->QuickLoad(); } }

void ASdVCharacter::BuildInput()
{
	// Eingaben zur Laufzeit erzeugt, damit kein Editor-Asset noetig ist. Belegung = Platzhalter.
	MappingContext = NewObject<UInputMappingContext>(this);
	Actions.Reset();
}

void ASdVCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
	BuildInput();

	UEnhancedInputComponent* Input = Cast<UEnhancedInputComponent>(PlayerInputComponent);
	if (Input == nullptr) { return; }

	auto MakeAction = [this](EInputActionValueType Type)
	{
		UInputAction* Action = NewObject<UInputAction>(this);
		Action->ValueType = Type;
		Actions.Add(Action);
		return Action;
	};
	auto Button = [&](const FKey& Key, void (ASdVCharacter::*Fn)())
	{
		UInputAction* A = MakeAction(EInputActionValueType::Boolean);
		MappingContext->MapKey(A, Key);
		Input->BindAction(A, ETriggerEvent::Started, this, Fn);
	};

	UInputAction* MoveAction = MakeAction(EInputActionValueType::Axis2D);
	MappingContext->MapKey(MoveAction, EKeys::D);
	MappingContext->MapKey(MoveAction, EKeys::A).Modifiers.Add(NewObject<UInputModifierNegate>(this));
	MappingContext->MapKey(MoveAction, EKeys::W).Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(this));
	FEnhancedActionKeyMapping& Back = MappingContext->MapKey(MoveAction, EKeys::S);
	Back.Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(this));
	Back.Modifiers.Add(NewObject<UInputModifierNegate>(this));
	Input->BindAction(MoveAction, ETriggerEvent::Triggered, this, &ASdVCharacter::Move);

	UInputAction* LookAction = MakeAction(EInputActionValueType::Axis2D);
	MappingContext->MapKey(LookAction, EKeys::Mouse2D);
	Input->BindAction(LookAction, ETriggerEvent::Triggered, this, &ASdVCharacter::Look);

	UInputAction* JumpAction = MakeAction(EInputActionValueType::Boolean);
	MappingContext->MapKey(JumpAction, EKeys::SpaceBar);
	Input->BindAction(JumpAction, ETriggerEvent::Started, this, &ACharacter::Jump);
	Input->BindAction(JumpAction, ETriggerEvent::Completed, this, &ACharacter::StopJumping);

	Button(EKeys::LeftMouseButton, &ASdVCharacter::Attack);
	Button(EKeys::V, &ASdVCharacter::TogglePerspective);
	Button(EKeys::E, &ASdVCharacter::Interact);
	Button(EKeys::H, &ASdVCharacter::Bandage);
	Button(EKeys::J, &ASdVCharacter::ToggleJournal);
	Button(EKeys::Tab, &ASdVCharacter::ToggleHelp); // F1-F5/F9 sind in Testbuilds Debug-Ansichten
	Button(EKeys::T, &ASdVCharacter::ToggleTactical);
	Button(EKeys::One, &ASdVCharacter::Order1);
	Button(EKeys::Two, &ASdVCharacter::Order2);
	Button(EKeys::Three, &ASdVCharacter::Order3);
	Button(EKeys::Four, &ASdVCharacter::Order4);
	Button(EKeys::K, &ASdVCharacter::QuickSave);
	Button(EKeys::L, &ASdVCharacter::QuickLoad);

	if (const APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		if (UEnhancedInputLocalPlayerSubsystem* InputSub = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(PC->GetLocalPlayer()))
		{
			InputSub->AddMappingContext(MappingContext, 0);
		}
	}
}

void ASdVCharacter::Move(const FInputActionValue& Value)
{
	const FVector2D Axis = Value.Get<FVector2D>();
	if (Controller == nullptr) { return; }
	const USdVWorldSubsystem* S = Sub();
	if (S != nullptr && S->IsTacticalViewOpen()) { return; } // in der Uebersicht wird befohlen, nicht gelaufen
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
