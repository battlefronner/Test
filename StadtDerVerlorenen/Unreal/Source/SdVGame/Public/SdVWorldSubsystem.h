// UNGETESTET – kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
// Bruecke zwischen Unreal und dem getesteten Kern (Sdv/SdvWorld.h).
// Die gesamte Spiellogik liegt im Kern; hier nur Laden, Speichern und Weiterreichen.
#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Sdv/SdvRegistry.h"
#include "Sdv/SdvWorld.h"
#include "SdVWorldSubsystem.generated.h"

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
	// Oeffnet/schliesst die taktische Uebersicht; nur waehrend eines Gefechts moeglich.
	UFUNCTION(BlueprintCallable, Category = "SdV") bool ToggleTacticalView();

	const sdv::Registry& GetRegistry() const { return Registry; }
	sdv::WorldState& GetWorldState() { return World; }

private:
	static FString DataDir();
	static FString SlotPath(const FString& SlotName);
	void CreatePrototypeWorld();

	sdv::Registry Registry;
	sdv::WorldState World;
	bool bRegistryValid = false;
};
