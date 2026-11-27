// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVHUD.h"

#include "SdVCharacter.h"
#include "SdVGameMode.h"
#include "SdVWorldSubsystem.h"

#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "HAL/PlatformTime.h"

namespace
{
	const FLinearColor SdVBlood(0.75f, 0.08f, 0.05f);
	const FLinearColor SdVPale(0.85f, 0.82f, 0.76f);
	const FLinearColor SdVDim(0.55f, 0.53f, 0.5f);
	const FLinearColor SdVGold(0.9f, 0.7f, 0.3f);
}

void ASdVHUD::Line(const FString& Text, float X, float& Y, const FLinearColor& Color, float Scale)
{
	DrawText(Text, Color, X, Y, GEngine->GetMediumFont(), Scale);
	Y += 22.f * Scale;
}

void ASdVHUD::Panel(float X, float Y, float W, float H)
{
	DrawRect(FLinearColor(0.f, 0.f, 0.f, 0.6f), X, Y, W, H);
}

void ASdVHUD::DrawHUD()
{
	Super::DrawHUD();
	if (Canvas == nullptr || GEngine == nullptr) { return; }
	const UGameInstance* GI = GetGameInstance();
	USdVWorldSubsystem* S = GI != nullptr ? GI->GetSubsystem<USdVWorldSubsystem>() : nullptr;
	if (S == nullptr) { return; }
	const sdv::WorldState& W = S->GetWorldState();
	const ASdVCharacter* Player = Cast<ASdVCharacter>(GetOwningPawn());
	const ASdVGameMode* Mode = GetWorld()->GetAuthGameMode<ASdVGameMode>();
	const double NowReal = FPlatformTime::Seconds();
	S->PruneNotices(NowReal);

	const float SW = Canvas->ClipX;
	const float SH = Canvas->ClipY;

	// Fadenkreuz
	DrawRect(SdVPale, SW * 0.5f - 2.f, SH * 0.5f - 2.f, 4.f, 4.f);

	// Zustand (oben links)
	Panel(16.f, 16.f, 360.f, 150.f);
	float Y = 24.f;
	const float HealthFrac = FMath::Clamp(W.Player.Health / 100.f, 0.f, 1.f);
	DrawRect(FLinearColor(0.15f, 0.02f, 0.02f), 26.f, Y + 2.f, 200.f, 14.f);
	DrawRect(SdVBlood, 26.f, Y + 2.f, 200.f * HealthFrac, 14.f);
	DrawText(FString::Printf(TEXT("%d"), W.Player.Health), SdVPale, 236.f, Y, GEngine->GetMediumFont());
	Y += 24.f;
	if (W.Player.Status == sdv::EPlayerStatus::Gefangen)
	{
		Line(FString::Printf(TEXT("GEFANGEN (%s) - [E] Ausbruch"), *S->FactionName(W.Player.CaptorFactionId)), 26.f, Y, SdVBlood);
	}
	else
	{
		Line(W.Player.bWounded ? TEXT("Verwundet - [H] Verband") : TEXT("Unversehrt"), 26.f, Y, W.Player.bWounded ? SdVGold : SdVDim);
	}
	Line(S->RegionLabel(W.Player.RegionId), 26.f, Y);
	int32 Bandages = 0;
	for (const std::string& Item : W.Player.Inventory) { if (Item == "item.proto.verband") { ++Bandages; } }
	Line(FString::Printf(TEXT("Verb\u00E4nde: %d   Perspektive: %s   Tick: %lld"), Bandages,
		W.Player.Perspective == sdv::EPerspective::FirstPerson ? TEXT("1. Person") : TEXT("3. Person"),
		static_cast<long long>(W.Tick)), 26.f, Y, SdVDim);
	if (!W.Battle.SkirmishId.empty()) { Line(TEXT("GEFECHT - [T] taktische \u00DCbersicht"), 26.f, Y, SdVBlood); }

	// Ziel unter dem Fadenkreuz
	if (Player != nullptr && !Player->FocusNpcId.empty())
	{
		if (const sdv::NpcRecord* N = W.FindNpc(Player->FocusNpcId))
		{
			float TY = SH * 0.5f + 30.f;
			const float TX = SW * 0.5f - 160.f;
			Panel(TX - 8.f, TY - 6.f, 336.f, 116.f);
			Line(S->EntityName(N->EntityId), TX, TY, N->bHostileToPlayer ? SdVBlood : SdVPale);
			Line(FString::Printf(TEXT("%s - Stufe %s"), *S->FactionName(N->FactionId), *S->EntityStage(N->EntityId)), TX, TY, SdVDim);
			Line(N->bIncapacitated ? TEXT("kampfunf\u00E4hig") : (N->bHostileToPlayer ? TEXT("feindselig") : TEXT("neutral")), TX, TY, SdVDim);
			if (N->bRivalOfPlayer || !N->Memories.empty())
			{
				Line(FString::Printf(TEXT("%sErinnerungen an dich: %d   Beziehung: %d"), N->bRivalOfPlayer ? TEXT("RIVALE - ") : TEXT(""),
					static_cast<int32>(N->Memories.size()), N->RelationshipToPlayer), TX, TY, SdVGold);
			}
		}
	}

	// Hinweise (rechts oben)
	{
		float NY = 24.f;
		for (const FSdVNotice& N : S->GetNotices())
		{
			float TW = 0.f, TH = 0.f;
			GetTextSize(N.Text, TW, TH, GEngine->GetMediumFont());
			Panel(SW - TW - 40.f, NY - 4.f, TW + 24.f, 26.f);
			DrawText(N.Text, SdVPale, SW - TW - 28.f, NY, GEngine->GetMediumFont());
			NY += 32.f;
		}
	}

	// Grosse Meldung (Mitte oben)
	if (Mode != nullptr && NowReal < Mode->BigMessageUntil)
	{
		float TW = 0.f, TH = 0.f;
		GetTextSize(Mode->BigMessage, TW, TH, GEngine->GetLargeFont(), 1.4f);
		DrawText(Mode->BigMessage, SdVBlood, (SW - TW) * 0.5f, SH * 0.22f, GEngine->GetLargeFont(), 1.4f);
	}

	// Taktische Uebersicht
	if (W.Battle.bTacticalViewOpen)
	{
		DrawRect(FLinearColor(0.05f, 0.f, 0.f, 0.35f), 0.f, 0.f, SW, SH);
		const float PX = SW * 0.5f - 300.f;
		float PY = SH * 0.32f;
		Panel(PX - 12.f, PY - 10.f, 624.f, 120.f + 24.f * static_cast<float>(W.Battle.Squads.size()));
		Line(TEXT("TAKTISCHE \u00DCBERSICHT (Zeit verlangsamt)"), PX, PY, SdVGold, 1.1f);
		for (const sdv::SquadState& Sq : W.Battle.Squads)
		{
			Line(FString::Printf(TEXT("%s %s - %s: %d einsatzf\u00E4hig - %s%s"), Sq.bPlayerCommand ? TEXT("[EIGEN]") : TEXT("[FEIND]"),
				*S->FactionName(Sq.FactionId), *S->EntityName(Sq.EntityId), Sq.Members, *USdVWorldSubsystem::ToF(sdv::ToString(Sq.Order)),
				Sq.bWithdrawn ? TEXT(" (zur\u00FCckgezogen)") : TEXT("")), PX, PY, Sq.bPlayerCommand ? SdVPale : SdVBlood);
		}
		PY += 10.f;
		Line(TEXT("[1] Halten   [2] Folgen   [3] Angreifen   [4] R\u00FCckzug   [T] zur\u00FCck in den Kampf"), PX, PY, SdVDim);
	}

	// Journal (nur bekanntes Wissen)
	if (Player != nullptr && Player->bJournalOpen)
	{
		const float JX = 16.f;
		float JY = 190.f;
		const int32 Count = S->GetJournalCount();
		Panel(JX, JY - 8.f, FMath::Min(SW - 32.f, 900.f), 44.f + 22.f * static_cast<float>(FMath::Max(1, Count)));
		Line(TEXT("JOURNAL - nur, was du erfahren hast"), JX + 10.f, JY, SdVGold);
		if (Count == 0) { Line(TEXT("Noch keine Eintr\u00E4ge."), JX + 10.f, JY, SdVDim); }
		for (int32 I = 0; I < Count; ++I) { Line(S->JournalText(I), JX + 10.f, JY); }
	}

	// Steuerung
	if (Player != nullptr && Player->bHelpOpen)
	{
		const TCHAR* const Help[] = {
			TEXT("STEUERUNG (Platzhalterbelegung)"),
			TEXT("WASD laufen   Maus umsehen   Leertaste springen"),
			TEXT("Linke Maustaste  Hieb"),
			TEXT("V  1./3. Person wechseln"),
			TEXT("T  taktische \u00DCbersicht (im Gefecht), dann 1-4 Befehle"),
			TEXT("H  Verband anlegen   E  Ausbruch (in Gefangenschaft)"),
			TEXT("J  Journal   K speichern   L laden   Tab Hilfe"),
			TEXT("(Falls alles lila/Drahtgitter aussieht: F3 dr\u00FCcken)"),
			TEXT(""),
			TEXT("Ablauf: Stadtwachen sind neutral - wer sie angreift, wird gejagt und eingesperrt."),
			TEXT("Hinter dem Tor liegt das Umland mit dem Milizlager; weiter \u00F6stlich lauern Untote."),
			TEXT("Nachrichten aus der Ferne erreichen dich nur \u00FCber Boten im Umland."),
		};
		float HY = SH * 0.5f - 140.f;
		const float HX = SW * 0.5f - 330.f;
		Panel(HX - 12.f, HY - 10.f, 680.f, 22.f * static_cast<float>(UE_ARRAY_COUNT(Help)) + 20.f);
		for (const TCHAR* L : Help) { Line(L, HX, HY, L == Help[0] ? SdVGold : SdVPale); }
	}
}
