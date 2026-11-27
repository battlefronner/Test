// UNGETESTET - kein UE5-Editor in der Entwicklungsumgebung verfuegbar.
#include "SdVWorldSubsystem.h"

#include "HAL/PlatformFileManager.h"
#include "HAL/PlatformTime.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "HAL/FileManager.h"
#include "Misc/DateTime.h"
#include "Misc/EngineVersion.h"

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
	World = sdv::CreateSliceWorld();
	SessionLogPath = FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("SdVLogs"),
		FString::Printf(TEXT("Sitzung_%s.txt"), *FDateTime::Now().ToString(TEXT("%Y-%m-%d_%H-%M-%S"))));
	FPlatformFileManager::Get().GetPlatformFile().CreateDirectoryTree(*FPaths::GetPath(SessionLogPath));
	LogEvent(FString::Printf(TEXT("SITZUNG Engine=%s"), *FEngineVersion::Current().ToString()));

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
		PushNotice(TEXT("FEHLER: Canon-Daten nicht gefunden (siehe Output-Log, LogSdV)"), 30.f);
		return;
	}

	sdv::LoadReport Report;
	Registry = sdv::LoadRegistry(In, Report);
	for (const std::string& E : Report.Errors) { UE_LOG(LogSdV, Error, TEXT("%s"), *ToF(E)); }
	bRegistryValid = Report.Ok();
	UE_LOG(LogSdV, Log, TEXT("Register: %d Positionen, %d Fehler"), static_cast<int32>(Registry.Entities.size()),
		static_cast<int32>(Report.Errors.size()));
	LogEvent(FString::Printf(TEXT("REGISTER %d Positionen, %d Fehler"), static_cast<int32>(Registry.Entities.size()),
		static_cast<int32>(Report.Errors.size())));

	std::vector<std::string> Errors;
	if (bRegistryValid && !sdv::ValidateWorldAgainstRegistry(World, Registry, Errors))
	{
		for (const std::string& E : Errors) { UE_LOG(LogSdV, Error, TEXT("%s"), *ToF(E)); }
	}
}

bool USdVWorldSubsystem::IsFirstPerson() const { return World.Player.Perspective == sdv::EPerspective::FirstPerson; }
void USdVWorldSubsystem::TogglePerspective() { sdv::TogglePerspective(World); }
void USdVWorldSubsystem::AdvanceWorld(int32 Ticks) { sdv::AdvanceWorld(World, Ticks); }
int32 USdVWorldSubsystem::GetJournalCount() const { return static_cast<int32>(World.Journal.size()); }
bool USdVWorldSubsystem::IsPlayerCaptive() const { return World.Player.Status == sdv::EPlayerStatus::Gefangen; }
bool USdVWorldSubsystem::IsTacticalViewOpen() const { return World.Battle.bTacticalViewOpen; }

bool USdVWorldSubsystem::ToggleTacticalView()
{
	return World.Battle.bTacticalViewOpen ? sdv::CloseTacticalView(World) : sdv::OpenTacticalView(World);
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
		UE_LOG(LogSdV, Error, TEXT("Laden fehlgeschlagen: %s"), *ToF(Err));
		return false;
	}
	World = Loaded;
	return true;
}

FString USdVWorldSubsystem::EntityName(const std::string& EntityId) const
{
	const sdv::EntityDef* E = Registry.FindEntity(EntityId);
	return E != nullptr ? ToF(E->Name) : ToF(EntityId);
}

FString USdVWorldSubsystem::EntityStage(const std::string& EntityId) const
{
	const sdv::EntityDef* E = Registry.FindEntity(EntityId);
	return E != nullptr ? ToF(E->Stage.Raw) : FString(TEXT("?"));
}

FString USdVWorldSubsystem::FactionName(const std::string& FactionId) const
{
	const sdv::FactionDef* F = Registry.FindFaction(FactionId);
	return F != nullptr ? ToF(F->CanonName) : ToF(FactionId);
}

FString USdVWorldSubsystem::RegionLabel(const std::string& RegionId) const
{
	const sdv::RegionState* R = World.FindRegion(RegionId);
	return R != nullptr ? ToF(R->Label) : ToF(RegionId);
}

FString USdVWorldSubsystem::JournalText(int32 Index) const
{
	if (Index < 0 || Index >= static_cast<int32>(World.Journal.size())) { return FString(); }
	return ToF(sdv::DescribeJournalEntry(World, Registry, World.Journal[static_cast<size_t>(Index)]));
}

void USdVWorldSubsystem::PushNotice(const FString& Text, float Seconds)
{
	// Gleicher Hinweis wird nur verlaengert, nicht doppelt angezeigt.
	for (FSdVNotice& Existing : Notices)
	{
		if (Existing.Text == Text) { Existing.UntilRealSeconds = FPlatformTime::Seconds() + Seconds; return; }
	}
	FSdVNotice N;
	N.Text = Text;
	N.UntilRealSeconds = FPlatformTime::Seconds() + Seconds;
	Notices.Add(N);
	if (Notices.Num() > 6) { Notices.RemoveAt(0); }
}

void USdVWorldSubsystem::LogEvent(const FString& Text)
{
	const FString Line = FString::Printf(TEXT("[%s][Tick %lld] %s\n"), *FDateTime::Now().ToString(TEXT("%H:%M:%S")),
		static_cast<long long>(World.Tick), *Text);
	UE_LOG(LogSdV, Log, TEXT("%s"), *Text);
	if (!SessionLogPath.IsEmpty())
	{
		FFileHelper::SaveStringToFile(Line, *SessionLogPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM,
			&IFileManager::Get(), FILEWRITE_Append);
	}
}

void USdVWorldSubsystem::PruneNotices(double NowReal)
{
	Notices.RemoveAll([NowReal](const FSdVNotice& N) { return N.UntilRealSeconds < NowReal; });
}
