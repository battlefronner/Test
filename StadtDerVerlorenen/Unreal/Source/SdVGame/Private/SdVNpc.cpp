// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVNpc.h"

#include "SdVBlock.h"
#include "SdVGameMode.h"
#include "SdVWorldSubsystem.h"

#include "AIController.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/GameInstance.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "UObject/ConstructorHelpers.h"

namespace
{
	constexpr float SdVLeashRange = 3500.f; // Platzhalter
}

ASdVNpc::ASdVNpc()
{
	PrimaryActorTick.bCanEverTick = true;
	AIControllerClass = AAIController::StaticClass();
	AutoPossessAI = EAutoPossessAI::PlacedInWorldOrSpawned;
	GetCapsuleComponent()->InitCapsuleSize(34.f, 88.f);
	GetCharacterMovement()->bOrientRotationToMovement = true;
	GetCharacterMovement()->RotationRate = FRotator(0.f, 540.f, 0.f);
	bUseControllerRotationYaw = false;

	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cylinder(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Sphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));

	Body = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Body"));
	Body->SetupAttachment(GetCapsuleComponent());
	Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Body->SetRelativeScale3D(FVector(0.6f, 0.6f, 1.45f));
	Body->SetRelativeLocation(FVector(0.f, 0.f, -88.f + 72.5f));

	Head = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Head"));
	Head->SetupAttachment(GetCapsuleComponent());
	Head->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Head->SetRelativeScale3D(FVector(0.35f));
	Head->SetRelativeLocation(FVector(0.f, 0.f, 70.f));

	if (Cylinder.Succeeded()) { Body->SetStaticMesh(Cylinder.Object); }
	if (Sphere.Succeeded()) { Head->SetStaticMesh(Sphere.Object); }
}

USdVWorldSubsystem* ASdVNpc::Sub() const
{
	const UGameInstance* GI = GetGameInstance();
	return GI != nullptr ? GI->GetSubsystem<USdVWorldSubsystem>() : nullptr;
}

void ASdVNpc::InitFromRecord(const std::string& InNpcId)
{
	NpcId = InNpcId;
	Home = GetActorLocation();
	Goal = Home;
	USdVWorldSubsystem* S = Sub();
	const sdv::NpcRecord* Rec = S != nullptr ? S->GetWorldState().FindNpc(NpcId) : nullptr;
	if (Rec == nullptr) { return; }
	Home = FVector(Rec->Home.X, Rec->Home.Y, Rec->Home.Z);
	Goal = Home;
	FactionId = Rec->FactionId;

	// PLATZHALTER-Werte je Fraktion (keine Ableitung aus Canon-Stufen).
	float Speed = 450.f;
	if (FactionId == "f19") { MaxHits = 3; AttackDamage = 10; AggroRange = 2200.f; Speed = 280.f; BaseColor = FLinearColor(0.22f, 0.32f, 0.12f); }
	else if (FactionId == "f01") { MaxHits = 4; AttackDamage = 15; AggroRange = 3000.f; Speed = 480.f; BaseColor = FLinearColor(0.35f, 0.04f, 0.04f); }
	else if (FactionId == "f17") { MaxHits = 4; AttackDamage = 12; AggroRange = 2500.f; Speed = 460.f; BaseColor = FLinearColor(0.28f, 0.2f, 0.1f); }
	HitsLeft = MaxHits;
	GetCharacterMovement()->MaxWalkSpeed = Speed;
	ASdVBlock::Tint(Body, BaseColor);
	ASdVBlock::Tint(Head, BaseColor * 0.8f);
	ApplyDown(Rec->bIncapacitated);
}

void ASdVNpc::ApplyDown(bool bNowDown)
{
	if (bDown == bNowDown && bNowDown == false) { return; }
	bDown = bNowDown;
	if (bDown)
	{
		Body->SetRelativeRotation(FRotator(90.f, 0.f, 0.f));
		Body->SetRelativeLocation(FVector(0.f, 0.f, -70.f));
		Head->SetRelativeLocation(FVector(80.f, 0.f, -70.f));
		GetCapsuleComponent()->SetCollisionResponseToChannel(ECC_Pawn, ECR_Ignore);
		GetCharacterMovement()->StopMovementImmediately();
		GetCharacterMovement()->DisableMovement();
	}
	else
	{
		Body->SetRelativeRotation(FRotator::ZeroRotator);
		Body->SetRelativeLocation(FVector(0.f, 0.f, -88.f + 72.5f));
		Head->SetRelativeLocation(FVector(0.f, 0.f, 70.f));
		GetCapsuleComponent()->SetCollisionResponseToChannel(ECC_Pawn, ECR_Block);
		GetCharacterMovement()->SetMovementMode(MOVE_Walking);
		HitsLeft = MaxHits;
	}
}

void ASdVNpc::FlashHit()
{
	ASdVBlock::Tint(Body, FLinearColor(0.9f, 0.05f, 0.02f));
	FlashUntil = GetWorld()->GetTimeSeconds() + 0.15f;
}

void ASdVNpc::ReceiveHit(int32 Damage, AActor* Source, bool bByPlayer)
{
	USdVWorldSubsystem* S = Sub();
	if (bDown || S == nullptr) { return; }
	sdv::NpcRecord* Rec = S->GetWorldState().FindNpc(NpcId);
	if (Rec == nullptr) { return; }

	if (bByPlayer && !Rec->bHostileToPlayer)
	{
		sdv::ReportPlayerAggression(S->GetWorldState(), NpcId);
		S->LogEvent(FString::Printf(TEXT("ANGRIFF Spieler auf %s (%s)"), *S->EntityName(Rec->EntityId), *USdVWorldSubsystem::ToF(NpcId)));
		S->PushNotice(FString::Printf(TEXT("Angriff auf %s - die %s in der N\u00E4he sind alarmiert."),
			*S->EntityName(Rec->EntityId), *S->FactionName(FactionId)));
	}

	HitsLeft -= Damage;
	FlashHit();
	if (Source != nullptr)
	{
		const FVector Away = (GetActorLocation() - Source->GetActorLocation()).GetSafeNormal2D();
		LaunchCharacter(Away * 450.f + FVector(0.f, 0.f, 150.f), true, false);
	}

	if (HitsLeft > 0) { return; }
	const FString Name = S->EntityName(Rec->EntityId);
	sdv::ReportNpcIncapacitated(S->GetWorldState(), NpcId, bByPlayer);
	S->LogEvent(FString::Printf(TEXT("KAMPFUNFAEHIG %s durch %s"), *USdVWorldSubsystem::ToF(NpcId), bByPlayer ? TEXT("Spieler") : TEXT("NPC")));
	ApplyDown(true);
	if (bByPlayer)
	{
		S->PushNotice(FString::Printf(TEXT("%s ist kampfunf\u00E4hig - und wird sich an dich erinnern."), *Name));
	}
}

AActor* ASdVNpc::ChooseTarget()
{
	USdVWorldSubsystem* S = Sub();
	APawn* Player = UGameplayStatics::GetPlayerPawn(this, 0);
	if (S == nullptr) { return nullptr; }
	const sdv::WorldState& W = S->GetWorldState();
	const sdv::NpcRecord* Rec = W.FindNpc(NpcId);
	if (Rec == nullptr) { return nullptr; }
	const bool bPlayerFree = W.Player.Status == sdv::EPlayerStatus::Frei && Player != nullptr;
	const FVector Me = GetActorLocation();

	Goal = Home;
	GoalStop = 150.f;

	const sdv::SquadState* MySquad = Rec->SquadId.empty() ? nullptr : W.Battle.FindSquad(Rec->SquadId);
	if (MySquad != nullptr && !MySquad->bWithdrawn)
	{
		// Gegner im Gefecht: einsatzfaehige NPCs der Gegenseite (+ Spieler fuer die Gegenseite des Spielers).
		AActor* Best = nullptr;
		float BestDist = TNumericLimits<float>::Max();
		for (TActorIterator<ASdVNpc> It(GetWorld()); It; ++It)
		{
			ASdVNpc* Other = *It;
			if (Other == this || Other->IsDown()) { continue; }
			const sdv::NpcRecord* ORec = W.FindNpc(Other->GetNpcId());
			const sdv::SquadState* OSquad = ORec != nullptr && !ORec->SquadId.empty() ? W.Battle.FindSquad(ORec->SquadId) : nullptr;
			if (OSquad == nullptr || OSquad->bWithdrawn || OSquad->bPlayerCommand == MySquad->bPlayerCommand) { continue; }
			const float D = FVector::Dist2D(Me, Other->GetActorLocation());
			if (D < BestDist) { BestDist = D; Best = Other; }
		}
		if (!MySquad->bPlayerCommand && bPlayerFree)
		{
			const float D = FVector::Dist2D(Me, Player->GetActorLocation());
			if (D < BestDist) { BestDist = D; Best = Player; }
		}

		if (MySquad->bPlayerCommand)
		{
			switch (MySquad->Order)
			{
			case sdv::ESquadOrder::Angreifen:
				return Best;
			case sdv::ESquadOrder::Folgen:
				if (Player != nullptr) { Goal = Player->GetActorLocation(); GoalStop = 320.f; }
				return BestDist < 700.f ? Best : nullptr;
			case sdv::ESquadOrder::Halten:
			case sdv::ESquadOrder::Rueckzug:
			default:
				return BestDist < 700.f ? Best : nullptr;
			}
		}
		return BestDist < AggroRange * 1.5f ? Best : nullptr;
	}

	// Ausserhalb eines Gefechts verfolgen NPCs nur bis zu einer Leine um ihren Ausgangspunkt (Platzhalter).
	if (Rec->bHostileToPlayer && bPlayerFree && FVector::Dist2D(Me, Player->GetActorLocation()) < AggroRange &&
		FVector::Dist2D(Home, Player->GetActorLocation()) < SdVLeashRange)
	{
		return Player;
	}
	return nullptr;
}

void ASdVNpc::MoveTowards(const FVector& Target, float StopDistance)
{
	FVector Dir = Target - GetActorLocation();
	Dir.Z = 0.f;
	if (Dir.Size() <= StopDistance) { return; }
	AddMovementInput(Dir.GetSafeNormal(), 1.f);
}

void ASdVNpc::TryAttack(AActor* Target)
{
	const float Now = GetWorld()->GetTimeSeconds();
	if (Now < NextAttackTime) { return; }
	NextAttackTime = Now + AttackCooldown;
	SetActorRotation(FRotator(0.f, (Target->GetActorLocation() - GetActorLocation()).Rotation().Yaw, 0.f));

	if (ASdVNpc* OtherNpc = Cast<ASdVNpc>(Target))
	{
		OtherNpc->ReceiveHit(1, this, false);
	}
	else if (ASdVGameMode* GM = GetWorld()->GetAuthGameMode<ASdVGameMode>())
	{
		GM->DamagePlayer(AttackDamage, this);
	}
}

void ASdVNpc::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	const sdv::NpcRecord* Rec = S->GetWorldState().FindNpc(NpcId);
	if (Rec == nullptr) { return; }

	if (Rec->bIncapacitated != bDown) { ApplyDown(Rec->bIncapacitated); }
	if (bDown) { return; }
	if (FlashUntil > 0.f && GetWorld()->GetTimeSeconds() > FlashUntil)
	{
		FlashUntil = 0.f;
		ASdVBlock::Tint(Body, BaseColor);
	}

	AActor* Target = ChooseTarget();
	if (Target != nullptr)
	{
		MoveTowards(Target->GetActorLocation(), 120.f);
		if (FVector::Dist2D(GetActorLocation(), Target->GetActorLocation()) < 190.f) { TryAttack(Target); }
	}
	else
	{
		MoveTowards(Goal, GoalStop);
	}
}
