// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Bruecke zwischen Unreal und dem getesteten Kern (Sdv/SdvWorld.h).
// Die gesamte Spiellogik liegt im Kern; hier nur Laden, Speichern, Texte und Hinweise.
#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Sdv/SdvRegistry.h"
#include "Sdv/SdvWorld.h"
#include "SdVWorldSubsystem.generated.h"

struct FSdVNotice
{
	FString Text;
	double UntilRealSeconds = 0.0;
};

UCLASS()
class SDVGAME_API USdVWorldSubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;

	UFUNCTION(BlueprintCallable, Category = "SdV") bool IsRegistryValid() const { return bRegistryValid; }
	UFUNCTION(BlueprintCallable, Category = "SdV") bool IsFirstPerson() const;
	UFUNCTION(BlueprintCallable, Category = "SdV") void TogglePerspective();
	UFUNCTION(BlueprintCallable, Category = "SdV") void AdvanceWorld(int32 Ticks);
	UFUNCTION(BlueprintCallable, Category = "SdV") bool SaveToSlot(const FString& SlotName);
	UFUNCTION(BlueprintCallable, Category = "SdV") bool LoadFromSlot(const FString& SlotName);
	UFUNCTION(BlueprintCallable, Category = "SdV") int32 GetJournalCount() const;
	UFUNCTION(BlueprintCallable, Category = "SdV") bool IsPlayerCaptive() const;
	UFUNCTION(BlueprintCallable, Category = "SdV") bool IsTacticalViewOpen() const;
	UFUNCTION(BlueprintCallable, Category = "SdV") bool ToggleTacticalView();

	const sdv::Registry& GetRegistry() const { return Registry; }
	sdv::WorldState& GetWorldState() { return World; }
	const sdv::WorldState& GetWorldState() const { return World; }

	// Anzeigetexte aus dem Canon-Register (Rohtexte, unveraendert).
	FString EntityName(const std::string& EntityId) const;
	FString EntityStage(const std::string& EntityId) const;
	FString FactionName(const std::string& FactionId) const;
	FString RegionLabel(const std::string& RegionId) const;
	FString JournalText(int32 Index) const;

	void PushNotice(const FString& Text, float Seconds = 5.f);
	// Sitzungsprotokoll: Unreal/Saved/SdVLogs/Sitzung_<Datum>.txt (+ Output-Log, Kategorie LogSdV)
	void LogEvent(const FString& Text);
	const FString& GetSessionLogPath() const { return SessionLogPath; }
	const TArray<FSdVNotice>& GetNotices() const { return Notices; }
	void PruneNotices(double NowReal);

	static FString ToF(const std::string& S) { return FString(UTF8_TO_TCHAR(S.c_str())); }
	static std::string ToS(const FString& S) { return std::string(TCHAR_TO_UTF8(*S)); }

private:
	static FString DataDir();
	static FString SlotPath(const FString& SlotName);

	sdv::Registry Registry;
	sdv::WorldState World;
	bool bRegistryValid = false;
	TArray<FSdVNotice> Notices;
	FString SessionLogPath;
};
