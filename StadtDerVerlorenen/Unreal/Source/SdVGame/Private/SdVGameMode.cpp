// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Alle Orte sind PROTOTYP-Geometrie aus Grundformen und keine Canon-Orte.
#include "SdVGameMode.h"

#include "SdVBlock.h"
#include "SdVCharacter.h"
#include "SdVHUD.h"
#include "SdVNpc.h"
#include "SdVWorldSubsystem.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/GameInstance.h"
#include "Engine/PointLight.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/PlatformTime.h"
#include "Misc/App.h"
#include "Kismet/GameplayStatics.h"
#include "TimerManager.h"

namespace
{
	const TCHAR* const SdVQuickSlot = TEXT("Schnellspeicher");
	constexpr float SdVSecondsPerWorldTick = 2.f;   // Platzhalter
	constexpr float SdVTacticalTimeDilation = 0.3f; // Platzhalter
	constexpr float SdVBattleTriggerDistance = 2600.f;

	FVector SdVToVec(const sdv::Vec3& V) { return FVector(V.X, V.Y, V.Z); }
	sdv::Vec3 SdVToCore(const FVector& V) { return sdv::Vec3{V.X, V.Y, V.Z}; }

	// Deterministischer Zufall fuer die Baumverteilung.
	uint32 SdVNextRand(uint32& State)
	{
		State = State * 1664525u + 1013904223u;
		return State >> 8;
	}
}

ASdVGameMode::ASdVGameMode()
{
	PrimaryActorTick.bCanEverTick = true;
	DefaultPawnClass = ASdVCharacter::StaticClass();
	HUDClass = ASdVHUD::StaticClass();
}

USdVWorldSubsystem* ASdVGameMode::Sub() const
{
	const UGameInstance* GI = GetGameInstance();
	return GI != nullptr ? GI->GetSubsystem<USdVWorldSubsystem>() : nullptr;
}

void ASdVGameMode::StartPlay()
{
	CubeMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	CylinderMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	ConeMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cone.Cone"));

	Super::StartPlay();

	BuildStaticWorld();
	SpawnNpcs();
	if (USdVWorldSubsystem* S = Sub())
	{
		KnownJournalCount = S->GetJournalCount();
		S->PushNotice(TEXT("Tab: Steuerung anzeigen"), 12.f);
	}
	ShowBig(TEXT("STADT DER VERLORENEN - Vertical Slice (Prototyp)"), 5.f);
	GetWorldTimerManager().SetTimer(WorldTimer, this, &ASdVGameMode::WorldTick, SdVSecondsPerWorldTick, true);
	if (USdVWorldSubsystem* S = Sub()) { S->LogEvent(TEXT("SPIEL_START Welt aufgebaut")); }
}

void ASdVGameMode::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	// Geglaettete Bildrate fuer das Sitzungsprotokoll.
	const float RealDelta = static_cast<float>(FApp::GetDeltaTime());
	if (RealDelta > 0.f) { LastFps = LastFps * 0.95f + (1.f / RealDelta) * 0.05f; }
}

void ASdVGameMode::EndPlay(const EEndPlayReason::Type Reason)
{
	if (USdVWorldSubsystem* S = Sub()) { S->LogEvent(TEXT("SPIEL_ENDE")); }
	Super::EndPlay(Reason);
}

void ASdVGameMode::RestartPlayer(AController* NewPlayer)
{
	const USdVWorldSubsystem* S = Sub();
	const FVector Spawn = S != nullptr ? SdVToVec(S->GetWorldState().Player.Pos) : FVector(-2000.0, 0.0, 150.0);
	RestartPlayerAtTransform(NewPlayer, FTransform(FRotator::ZeroRotator, Spawn));
}

ASdVBlock* ASdVGameMode::Block(UStaticMesh* Mesh, const FVector& Center, const FVector& Size, const FLinearColor& Color,
	float Yaw, bool bCollision)
{
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	ASdVBlock* B = GetWorld()->SpawnActor<ASdVBlock>(ASdVBlock::StaticClass(), Center, FRotator(0.f, Yaw, 0.f), Params);
	if (B != nullptr) { B->Setup(Mesh, Size, Color, bCollision); }
	return B;
}

void ASdVGameMode::PointLight(const FVector& Location, const FLinearColor& Color, float Intensity, float Radius)
{
	APointLight* L = GetWorld()->SpawnActorDeferred<APointLight>(APointLight::StaticClass(), FTransform(Location));
	if (L == nullptr) { return; }
	L->GetLightComponent()->SetMobility(EComponentMobility::Movable);
	UGameplayStatics::FinishSpawningActor(L, FTransform(Location));
	if (UPointLightComponent* C = Cast<UPointLightComponent>(L->GetLightComponent()))
	{
		C->SetIntensity(Intensity);
		C->SetLightColor(Color);
		C->SetAttenuationRadius(Radius);
	}
}

void ASdVGameMode::SpawnLights()
{
	if (TActorIterator<ADirectionalLight>(GetWorld())) { return; } // Level hat bereits Licht

	const FTransform SunXf(FRotator(-14.f, 135.f, 0.f), FVector::ZeroVector);
	ADirectionalLight* Sun = GetWorld()->SpawnActorDeferred<ADirectionalLight>(ADirectionalLight::StaticClass(), SunXf);
	if (Sun != nullptr)
	{
		Sun->GetLightComponent()->SetMobility(EComponentMobility::Movable);
		UGameplayStatics::FinishSpawningActor(Sun, SunXf);
		if (UDirectionalLightComponent* C = Cast<UDirectionalLightComponent>(Sun->GetLightComponent()))
		{
			C->SetIntensity(5.f);
			C->SetLightColor(FLinearColor(1.f, 0.62f, 0.42f));
			C->SetAtmosphereSunLight(true);
		}
	}

	GetWorld()->SpawnActor<ASkyAtmosphere>(ASkyAtmosphere::StaticClass(), FTransform::Identity);

	ASkyLight* Sky = GetWorld()->SpawnActorDeferred<ASkyLight>(ASkyLight::StaticClass(), FTransform::Identity);
	if (Sky != nullptr)
	{
		Sky->GetLightComponent()->SetMobility(EComponentMobility::Movable);
		UGameplayStatics::FinishSpawningActor(Sky, FTransform::Identity);
		Sky->GetLightComponent()->SetIntensity(0.8f);
		Sky->GetLightComponent()->RecaptureSky();
	}

	AExponentialHeightFog* Fog = GetWorld()->SpawnActor<AExponentialHeightFog>(AExponentialHeightFog::StaticClass(), FTransform::Identity);
	if (Fog != nullptr)
	{
		Fog->GetComponent()->SetFogDensity(0.04f);
	}
}

void ASdVGameMode::BuildStaticWorld()
{
	if (TActorIterator<ASdVBlock>(GetWorld())) { return; } // bereits gebaut
	SpawnLights();

	const FLinearColor Mud(0.07f, 0.06f, 0.05f);
	const FLinearColor Cobble(0.11f, 0.11f, 0.12f);
	const FLinearColor Stone(0.17f, 0.16f, 0.15f);
	const FLinearColor DarkStone(0.09f, 0.09f, 0.1f);
	const FLinearColor Wood(0.16f, 0.09f, 0.05f);
	const FLinearColor Roof(0.13f, 0.05f, 0.04f);
	const FLinearColor Leaf(0.05f, 0.09f, 0.04f);
	const FLinearColor Canvas(0.25f, 0.22f, 0.16f);

	// Boden und Weltgrenzen
	Block(CubeMesh, FVector(0, 0, -50), FVector(18000, 8000, 100), Mud);
	Block(CubeMesh, FVector(-4650, 0, 1), FVector(8700, 8000, 2), Cobble);
	Block(CubeMesh, FVector(-9000, 0, 400), FVector(200, 8000, 800), DarkStone);
	Block(CubeMesh, FVector(9000, 0, 400), FVector(200, 8000, 800), DarkStone);
	Block(CubeMesh, FVector(0, 4000, 400), FVector(18000, 200, 800), DarkStone);
	Block(CubeMesh, FVector(0, -4000, 400), FVector(18000, 200, 800), DarkStone);

	// Stadtmauer mit Tor (Grenze Stadtzone/Umland bei x = 0)
	Block(CubeMesh, FVector(-300, -2225, 350), FVector(150, 3550, 700), Stone);
	Block(CubeMesh, FVector(-300, 2225, 350), FVector(150, 3550, 700), Stone);
	Block(CubeMesh, FVector(-300, -550, 450), FVector(320, 320, 900), Stone);
	Block(CubeMesh, FVector(-300, 550, 450), FVector(320, 320, 900), Stone);
	PointLight(FVector(-100, -550, 500), FLinearColor(1.f, 0.45f, 0.15f), 6000.f, 1400.f);
	PointLight(FVector(-100, 550, 500), FLinearColor(1.f, 0.45f, 0.15f), 6000.f, 1400.f);

	// Haeuser der Stadtzone (x, y, Breite, Tiefe, Hoehe)
	const float Houses[][5] = {
		{-1700, 1700, 900, 900, 600}, {-1700, -1750, 900, 900, 700}, {-3000, 2200, 1000, 800, 800},
		{-3100, -2400, 900, 1000, 650}, {-4300, 2300, 1000, 900, 900}, {-6200, 1800, 1200, 1000, 1000},
		{-6600, -1300, 900, 900, 700}, {-7900, 0, 1000, 2600, 1400},
	};
	for (const auto& H : Houses)
	{
		Block(CubeMesh, FVector(H[0], H[1], H[4] * 0.5f), FVector(H[2], H[3], H[4]), Stone);
		Block(ConeMesh, FVector(H[0], H[1], H[4] + 200.f), FVector(H[2] * 1.05f, H[3] * 1.05f, 400.f), Roof, 45.f, false);
	}

	// Gewahrsam (geschlossene Zelle um den Haltepunkt der Stadtzone)
	if (USdVWorldSubsystem* S = Sub())
	{
		if (const sdv::RegionState* R = S->GetWorldState().FindRegion("proto.stadtzone"))
		{
			const FVector C(R->Holding.X, R->Holding.Y, 0.f);
			Block(CubeMesh, C + FVector(0, 260, 220), FVector(600, 80, 440), DarkStone);
			Block(CubeMesh, C + FVector(0, -260, 220), FVector(600, 80, 440), DarkStone);
			Block(CubeMesh, C + FVector(260, 0, 220), FVector(80, 440, 440), DarkStone);
			Block(CubeMesh, C + FVector(-260, 0, 220), FVector(80, 440, 440), DarkStone);
			Block(CubeMesh, C + FVector(0, 0, 470), FVector(600, 600, 60), DarkStone);
			PointLight(C + FVector(0, 0, 350), FLinearColor(1.f, 0.5f, 0.2f), 1500.f, 500.f);
		}
	}

	// Marktplatz
	for (int32 I = 0; I < 6; ++I)
	{
		Block(CubeMesh, FVector(-2500 - 120 * I, 350 + 60 * (I % 2), 50 + 0), FVector(100, 100, 100), Wood, 15.f * I);
	}
	PointLight(FVector(-2600, 0, 250), FLinearColor(1.f, 0.4f, 0.12f), 4000.f, 1200.f);

	// Umland: Milizlager
	Block(ConeMesh, FVector(1200, 650, 175), FVector(500, 500, 350), Canvas, 0.f);
	Block(ConeMesh, FVector(1200, -650, 175), FVector(500, 500, 350), Canvas, 0.f);
	Block(ConeMesh, FVector(2050, 750, 175), FVector(500, 500, 350), Canvas, 0.f);
	Block(CubeMesh, FVector(1550, 0, 20), FVector(120, 120, 40), Wood);
	PointLight(FVector(1550, 0, 120), FLinearColor(1.f, 0.42f, 0.1f), 5000.f, 1300.f);
	for (int32 I = 0; I < 10; ++I)
	{
		Block(CylinderMesh, FVector(800, -900 + 200 * I, 120), FVector(40, 40, 240), Wood);
	}

	// Umland: Ruinen und Graeber (Untote)
	Block(CubeMesh, FVector(4200, -750, 150), FVector(1200, 90, 300), Stone, 8.f);
	Block(CubeMesh, FVector(5250, 600, 100), FVector(90, 1000, 200), Stone, -5.f);
	Block(CubeMesh, FVector(4700, 1100, 220), FVector(500, 90, 440), Stone, 30.f);
	for (int32 I = 0; I < 9; ++I)
	{
		Block(CubeMesh, FVector(5600 + 180 * (I % 3), -600 + 260 * (I / 3), 40), FVector(45, 15, 80), DarkStone, 5.f * I);
	}

	// Umland: Wald (deterministisch verteilt, frei um Lager und Ruinen)
	uint32 Seed = 1337u;
	int32 Placed = 0;
	for (int32 Attempt = 0; Attempt < 400 && Placed < 45; ++Attempt)
	{
		const float X = 600.f + static_cast<float>(SdVNextRand(Seed) % 8200u);
		const float Y = -3700.f + static_cast<float>(SdVNextRand(Seed) % 7400u);
		if (FVector2D::Distance(FVector2D(X, Y), FVector2D(1500, 0)) < 1100.f) { continue; }
		if (FVector2D::Distance(FVector2D(X, Y), FVector2D(4800, 0)) < 1300.f) { continue; }
		if (FMath::Abs(Y) < 250.f) { continue; } // Weg freihalten
		Block(CylinderMesh, FVector(X, Y, 250), FVector(60, 60, 500), Wood);
		Block(ConeMesh, FVector(X, Y, 800), FVector(420, 420, 700), Leaf, 0.f, false);
		++Placed;
	}
}

void ASdVGameMode::SpawnNpcs()
{
	for (TActorIterator<ASdVNpc> It(GetWorld()); It; ++It) { It->Destroy(); }
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	for (const sdv::NpcRecord& N : S->GetWorldState().Npcs)
	{
		if (N.RegionId != "proto.stadtzone" && N.RegionId != "proto.umland") { continue; }
		const FTransform Xf(SdVToVec(N.Pos));
		ASdVNpc* Npc = GetWorld()->SpawnActorDeferred<ASdVNpc>(ASdVNpc::StaticClass(), Xf, nullptr, nullptr,
			ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn);
		if (Npc == nullptr) { continue; }
		UGameplayStatics::FinishSpawningActor(Npc, Xf);
		Npc->InitFromRecord(N.NpcId);
	}
}

void ASdVGameMode::SyncActorsToCore()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	sdv::WorldState& W = S->GetWorldState();
	for (TActorIterator<ASdVNpc> It(GetWorld()); It; ++It)
	{
		if (sdv::NpcRecord* R = W.FindNpc(It->GetNpcId())) { R->Pos = SdVToCore(It->GetActorLocation()); }
	}
	if (const APawn* P = UGameplayStatics::GetPlayerPawn(this, 0)) { W.Player.Pos = SdVToCore(P->GetActorLocation()); }
}

void ASdVGameMode::RebuildDynamic()
{
	bRebuildPending = false;
	SetTacticalTime(false);
	SpawnNpcs();
	USdVWorldSubsystem* S = Sub();
	if (ASdVCharacter* P = Cast<ASdVCharacter>(UGameplayStatics::GetPlayerPawn(this, 0)))
	{
		if (S != nullptr) { P->SyncFromCore(); }
	}
	if (S != nullptr)
	{
		KnownJournalCount = S->GetJournalCount();
		bBattleWasActive = !S->GetWorldState().Battle.SkirmishId.empty();
	}
}

void ASdVGameMode::ShowBig(const FString& Text, float Seconds)
{
	BigMessage = Text;
	BigMessageUntil = FPlatformTime::Seconds() + Seconds;
}

void ASdVGameMode::SetTacticalTime(bool bTactical)
{
	UGameplayStatics::SetGlobalTimeDilation(this, bTactical ? SdVTacticalTimeDilation : 1.f);
}

void ASdVGameMode::WorldTick()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	sdv::WorldState& W = S->GetWorldState();
	sdv::AdvanceWorld(W, 1);

	// Gefecht beginnt, wenn der Spieler im Umland auf einsatzfaehige Untote trifft.
	const APawn* P = UGameplayStatics::GetPlayerPawn(this, 0);
	if (W.Battle.SkirmishId.empty() && P != nullptr && W.Player.Status == sdv::EPlayerStatus::Frei && W.Player.RegionId == "proto.umland")
	{
		bool bNear = false;
		for (TActorIterator<ASdVNpc> It(GetWorld()); It; ++It)
		{
			const sdv::NpcRecord* R = W.FindNpc(It->GetNpcId());
			if (R != nullptr && R->SquadId == "trupp.untote" && !R->bIncapacitated &&
				FVector::Dist2D(It->GetActorLocation(), P->GetActorLocation()) < SdVBattleTriggerDistance)
			{
				bNear = true;
			}
		}
		if (bNear && sdv::StartSkirmishFromNpcs(W, "proto.umland", "trupp.miliz", "trupp.untote"))
		{
			ShowBig(TEXT("GEFECHT - [T] taktische \u00DCbersicht"), 3.f);
			S->LogEvent(TEXT("GEFECHT_BEGINN Umland: trupp.miliz gegen trupp.untote"));
		}
	}

	const bool bBattleNow = !W.Battle.SkirmishId.empty();
	if (bBattleWasActive && !bBattleNow)
	{
		SetTacticalTime(false);
		const bool bWon = !W.EventLog.empty() && W.EventLog.back().Type == "GEFECHT_GEWONNEN";
		ShowBig(bWon ? TEXT("GEFECHT GEWONNEN") : TEXT("GEFECHT BEENDET"), 3.f);
		S->LogEvent(bWon ? TEXT("GEFECHT_ENDE gewonnen") : TEXT("GEFECHT_ENDE ohne Sieg"));
	}
	bBattleWasActive = bBattleNow;

	const int32 Count = S->GetJournalCount();
	for (int32 I = KnownJournalCount; I < Count; ++I)
	{
		const sdv::JournalEntry& J = W.Journal[static_cast<size_t>(I)];
		S->LogEvent(TEXT("JOURNAL ") + S->JournalText(I));
		S->PushNotice(J.Channel == "BOTE" ? TEXT("Ein Bote bringt Nachricht. [J] Journal") : TEXT("Neuer Journaleintrag. [J] Journal"), 6.f);
	}
	KnownJournalCount = Count;

	// Regelmaessiger Zustandsbericht ins Sitzungsprotokoll (alle 15 Welt-Takte).
	if (W.Tick % 15 == 0)
	{
		int32 Hostile = 0, Down = 0;
		for (const sdv::NpcRecord& N : W.Npcs) { Hostile += N.bHostileToPlayer ? 1 : 0; Down += N.bIncapacitated ? 1 : 0; }
		const FVector PL = P != nullptr ? P->GetActorLocation() : FVector::ZeroVector;
		S->LogEvent(FString::Printf(TEXT("STATUS Leben=%d Region=%s Pos=(%.0f,%.0f,%.0f) Feindselig=%d Kampfunfaehig=%d Gefecht=%s Journal=%d FPS=%.0f"),
			W.Player.Health, *USdVWorldSubsystem::ToF(W.Player.RegionId), PL.X, PL.Y, PL.Z, Hostile, Down,
			W.Battle.SkirmishId.empty() ? TEXT("nein") : TEXT("ja"), Count, LastFps));
	}
}

void ASdVGameMode::DamagePlayer(int32 Amount, ASdVNpc* Attacker)
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	sdv::WorldState& W = S->GetWorldState();
	if (W.Player.Status != sdv::EPlayerStatus::Frei || bRebuildPending) { return; }

	sdv::DefeatContext C;
	if (Attacker != nullptr)
	{
		C.VictorNpcId = Attacker->GetNpcId();
		if (const sdv::NpcRecord* R = W.FindNpc(C.VictorNpcId)) { C.VictorFactionId = R->FactionId; }
	}
	// PLATZHALTER: Untote nehmen keine Gefangenen; andere Fraktionen schon.
	C.bVictorTakesPrisoners = C.VictorFactionId != "f19";
	// PLATZHALTER: Verbuendete Miliz im laufenden Gefecht rettet den Spieler.
	const sdv::SquadState* Own = W.Battle.FindSquad("trupp.miliz");
	if (Own != nullptr && Own->Members > 0 && !Own->bWithdrawn)
	{
		C.AllyFactionId = "f17";
		C.SafeRegionId = "proto.umland";
	}

	if (W.Player.Health - Amount <= 0) { SyncActorsToCore(); }
	const sdv::DefeatResult R = sdv::ApplyPlayerDamage(W, Amount, C);
	if (!R.bHappened) { return; }

	switch (R.Outcome)
	{
	case sdv::EDefeatOutcome::Gerettet:
		ShowBig(TEXT("NIEDERGESTRECKT - die Miliz hat dich ins Lager geschleppt."), 5.f);
		break;
	case sdv::EDefeatOutcome::Gefangen:
		ShowBig(FString::Printf(TEXT("NIEDERGESTRECKT - gefangen genommen von: %s"), *S->FactionName(C.VictorFactionId)), 5.f);
		S->PushNotice(TEXT("Du sitzt im Gewahrsam. [E] Ausbruch versuchen"), 10.f);
		break;
	case sdv::EDefeatOutcome::Verletzt:
		ShowBig(TEXT("NIEDERGESTRECKT - schwer verwundet schleppst du dich davon."), 5.f);
		break;
	}
	S->PushNotice(TEXT("Du bist verwundet. [H] Verband anlegen"), 8.f);
	S->LogEvent(FString::Printf(TEXT("NIEDERLAGE Ausgang=%s Angreifer=%s Fraktion=%s Neue Region=%s"),
		R.Outcome == sdv::EDefeatOutcome::Gerettet ? TEXT("gerettet") : (R.Outcome == sdv::EDefeatOutcome::Gefangen ? TEXT("gefangen") : TEXT("verwundet")),
		*USdVWorldSubsystem::ToF(C.VictorNpcId), *USdVWorldSubsystem::ToF(C.VictorFactionId), *USdVWorldSubsystem::ToF(W.Player.RegionId)));
	// Neuaufbau erst im naechsten Frame: der angreifende NPC befindet sich gerade in seinem eigenen Tick.
	bRebuildPending = true;
	GetWorldTimerManager().SetTimerForNextTick(this, &ASdVGameMode::RebuildDynamic);
}

void ASdVGameMode::UpdatePlayerRegion(const FVector& Location)
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	sdv::WorldState& W = S->GetWorldState();
	// Prototyp-Grenze: Stadtmauer bei x = -300.
	const std::string Region = Location.X < -300.f ? "proto.stadtzone" : "proto.umland";
	if (Region == W.Player.RegionId) { return; }
	sdv::MovePlayer(W, Region);
	S->LogEvent(FString::Printf(TEXT("REGION %s"), *S->RegionLabel(Region)));
	S->PushNotice(FString::Printf(TEXT("Du betrittst: %s"), *S->RegionLabel(Region)), 3.f);
}

void ASdVGameMode::TryEscape()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr || !S->IsPlayerCaptive()) { return; }
	// PLATZHALTER: Ausbruch gelingt sofort. Bedingungen (Wachen, Werkzeug, Zeit) sind Canon-offen.
	SyncActorsToCore();
	sdv::ReleasePlayer(S->GetWorldState(), "proto.stadtzone");
	S->LogEvent(TEXT("AUSBRUCH aus dem Gewahrsam"));
	ShowBig(TEXT("AUSGEBROCHEN"), 2.5f);
	RebuildDynamic();
}

void ASdVGameMode::ToggleTacticalView()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	if (!S->ToggleTacticalView())
	{
		S->PushNotice(TEXT("Taktische \u00DCbersicht nur w\u00E4hrend eines Gefechts."), 2.5f);
		return;
	}
	SetTacticalTime(S->IsTacticalViewOpen());
}

void ASdVGameMode::IssueOrderKey(int32 Key)
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr || !S->IsTacticalViewOpen()) { return; }
	sdv::ESquadOrder Order = sdv::ESquadOrder::Halten;
	switch (Key)
	{
	case 2: Order = sdv::ESquadOrder::Folgen; break;
	case 3: Order = sdv::ESquadOrder::Angreifen; break;
	case 4: Order = sdv::ESquadOrder::Rueckzug; break;
	default: break;
	}
	const bool bOk = sdv::IssueOrder(S->GetWorldState(), "trupp.miliz", Order, Order == sdv::ESquadOrder::Angreifen ? "trupp.untote" : "");
	S->LogEvent(FString::Printf(TEXT("BEFEHL %s %s"), *USdVWorldSubsystem::ToF(sdv::ToString(Order)), bOk ? TEXT("ok") : TEXT("abgelehnt")));
	S->PushNotice(bOk ? FString::Printf(TEXT("Befehl an Miliz: %s"), *USdVWorldSubsystem::ToF(sdv::ToString(Order)))
		: FString(TEXT("Befehl nicht m\u00F6glich.")), 2.5f);
	if (S->GetWorldState().Battle.SkirmishId.empty()) { SetTacticalTime(false); }
}

void ASdVGameMode::UseBandage()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	const bool bOk = sdv::UseItem(S->GetWorldState(), "item.proto.verband");
	S->PushNotice(bOk ? TEXT("Verband angelegt.") : TEXT("Kein Verband im Inventar."), 2.5f);
}

void ASdVGameMode::QuickSave()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	SyncActorsToCore();
	const bool bSaved = S->SaveToSlot(SdVQuickSlot);
	S->LogEvent(bSaved ? TEXT("SPEICHERN ok") : TEXT("SPEICHERN FEHLER"));
	S->PushNotice(bSaved ? TEXT("Gespeichert.") : TEXT("Speichern fehlgeschlagen."), 2.5f);
}

void ASdVGameMode::QuickLoad()
{
	USdVWorldSubsystem* S = Sub();
	if (S == nullptr) { return; }
	if (!S->LoadFromSlot(SdVQuickSlot))
	{
		S->PushNotice(TEXT("Kein Spielstand gefunden (K speichert)."), 2.5f);
		return;
	}
	RebuildDynamic();
	S->LogEvent(TEXT("LADEN ok"));
	S->PushNotice(TEXT("Geladen."), 2.5f);
}
