// UNGETESTET – kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVWorldSubsystem.h"

#include "HAL/PlatformFileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

DEFINE_LOG_CATEGORY_STATIC(LogSdV, Log, All);

namespace
{
	bool SdVReadUtf8(const FString& Path, std::string& Out)
	{
		TArray<uint8> Bytes;
		if (!FFileHelper::LoadFileToArray(Bytes, *Path)) { return false; }
		Out.assign(reinterpret_cast<const char*>(Bytes.GetData()), Bytes.Num());
		return true;
	}

	bool SdVWriteUtf8(const FString& Path, const std::string& Text)
	{
		TArray<uint8> Bytes;
		Bytes.Append(reinterpret_cast<const uint8*>(Text.data()), static_cast<int32>(Text.size()));
		return FFileHelper::SaveArrayToFile(Bytes, *Path);
	}

	FString SdVToFString(const std::string& S) { return FString(UTF8_TO_TCHAR(S.c_str())); }
}

FString USdVWorldSubsystem::DataDir()
{
	// Data/ liegt neben dem Unreal-Ordner. Fuer gepackte Builds muss Data/ spaeter
	// per "Additional Non-Asset Directories to Copy" mitgeliefert werden (offen).
	return FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectDir(), TEXT(".."), TEXT("Data")));
}

FString USdVWorldSubsystem::SlotPath(const FString& SlotName)
{
	return FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("SdVSaves"), SlotName + TEXT(".sdvsave"));
}

void USdVWorldSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);

	sdv::RegistryInputs In;
	const FString Dir = DataDir();
	const bool bRead =
		SdVReadUtf8(Dir / TEXT("fraktionen.csv"), In.FactionsCsv) &&
		SdVReadUtf8(Dir / TEXT("Canon/01_PRODUKTIONSREGISTER_279_QUELLTREU.csv"), In.RegisterCsv) &&
		SdVReadUtf8(Dir / TEXT("canon_entscheidungen.csv"), In.DecisionsCsv) &&
		SdVReadUtf8(Dir / TEXT("Canon/Bestiarium_2_0_ABLEHNUNGEN_UND_OFFENE.csv"), In.RejectionsCsv);
	if (!bRead)
	{
		UE_LOG(LogSdV, Error, TEXT("Canon-Daten nicht gefunden in %s"), *Dir);
		return;
	}

	sdv::LoadReport Report;
	Registry = sdv::LoadRegistry(In, Report);
	for (const std::string& E : Report.Errors) { UE_LOG(LogSdV, Error, TEXT("%s"), *SdVToFString(E)); }
	bRegistryValid = Report.Ok();
	UE_LOG(LogSdV, Log, TEXT("Register: %d Positionen, %d Fehler"), static_cast<int32>(Registry.Entities.size()),
		static_cast<int32>(Report.Errors.size()));

	CreatePrototypeWorld();
}

void USdVWorldSubsystem::CreatePrototypeWorld()
{
	// Gleiche Prototyp-Belegung wie im Kerntest (Tests/sdv_tests.cpp, MakeSliceWorld).
	// Regions-IDs sind technische Platzhalter, keine Canon-Orte.
	World = sdv::WorldState();
	World.Player.RegionId = "proto.stadtzone";
	World.Regions.push_back({"proto.stadtzone", "f01", 100, "", 0, "", 0});
	World.Regions.push_back({"proto.umland", "f17", 100, "", 0, "", 0});
	World.Regions.push_back({"proto.fern_a", "f17", 30, "f19", 10, "proto.umland", 5});

	std::vector<std::string> Errors;
	if (bRegistryValid && !sdv::ValidateWorldAgainstRegistry(World, Registry, Errors))
	{
		for (const std::string& E : Errors) { UE_LOG(LogSdV, Error, TEXT("%s"), *SdVToFString(E)); }
	}
}

bool USdVWorldSubsystem::IsFirstPerson() const
{
	return World.Player.Perspective == sdv::EPerspective::FirstPerson;
}

void USdVWorldSubsystem::TogglePerspective()
{
	sdv::TogglePerspective(World);
}

void USdVWorldSubsystem::AdvanceWorld(int32 Ticks)
{
	sdv::AdvanceWorld(World, Ticks);
}

bool USdVWorldSubsystem::SaveToSlot(const FString& SlotName)
{
	const FString Path = SlotPath(SlotName);
	FPlatformFileManager::Get().GetPlatformFile().CreateDirectoryTree(*FPaths::GetPath(Path));
	const bool bOk = SdVWriteUtf8(Path, sdv::SaveWorld(World));
	UE_LOG(LogSdV, Log, TEXT("Speichern %s: %s"), *Path, bOk ? TEXT("ok") : TEXT("FEHLER"));
	return bOk;
}

bool USdVWorldSubsystem::LoadFromSlot(const FString& SlotName)
{
	std::string Text;
	if (!SdVReadUtf8(SlotPath(SlotName), Text)) { return false; }
	sdv::WorldState Loaded;
	std::string Err;
	if (!sdv::LoadWorld(Text, Loaded, Err))
	{
		UE_LOG(LogSdV, Error, TEXT("Laden fehlgeschlagen: %s"), *SdVToFString(Err));
		return false;
	}
	World = Loaded;
	return true;
}

bool USdVWorldSubsystem::IsPlayerCaptive() const
{
	return World.Player.Status == sdv::EPlayerStatus::Gefangen;
}

bool USdVWorldSubsystem::IsTacticalViewOpen() const
{
	return World.Battle.bTacticalViewOpen;
}

bool USdVWorldSubsystem::ToggleTacticalView()
{
	return World.Battle.bTacticalViewOpen ? sdv::CloseTacticalView(World) : sdv::OpenTacticalView(World);
}

int32 USdVWorldSubsystem::GetJournalCount() const
{
	return static_cast<int32>(World.Journal.size());
}
