// Prints the apps whose microphone input is running right now, one JSON object per line:
//   {"pid":123,"bundleId":"com.tinyspeck.slackmacgap","name":"Slack"}
// Used by always-on dictation (src/mic-activity.cjs). Needs macOS 14.2+ (Core Audio process objects).
// Build on a Mac: swiftc -O native/mic-users.swift -o native/bin/mic-users   (npm run build:mac-helper)
import AppKit
import CoreAudio
import Foundation

func address(_ selector: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
}

var listAddress = address(kAudioHardwarePropertyProcessObjectList)
var size: UInt32 = 0
let system = AudioObjectID(kAudioObjectSystemObject)
guard AudioObjectGetPropertyDataSize(system, &listAddress, 0, nil, &size) == noErr else { exit(1) }
var processes = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
guard AudioObjectGetPropertyData(system, &listAddress, 0, nil, &size, &processes) == noErr else { exit(1) }

for process in processes {
  var running: UInt32 = 0
  var runningSize = UInt32(MemoryLayout<UInt32>.size)
  var runningAddress = address(kAudioProcessPropertyIsRunningInput)
  guard AudioObjectGetPropertyData(process, &runningAddress, 0, nil, &runningSize, &running) == noErr, running != 0 else { continue }

  var pid: pid_t = 0
  var pidSize = UInt32(MemoryLayout<pid_t>.size)
  var pidAddress = address(kAudioProcessPropertyPID)
  _ = AudioObjectGetPropertyData(process, &pidAddress, 0, nil, &pidSize, &pid)

  var bundle: Unmanaged<CFString>?
  var bundleSize = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  var bundleAddress = address(kAudioProcessPropertyBundleID)
  _ = AudioObjectGetPropertyData(process, &bundleAddress, 0, nil, &bundleSize, &bundle)
  let bundleId = (bundle?.takeRetainedValue() as String?) ?? ""

  let name = NSRunningApplication(processIdentifier: pid)?.localizedName ?? bundleId
  let line: [String: Any] = ["pid": Int(pid), "bundleId": bundleId, "name": name]
  if let data = try? JSONSerialization.data(withJSONObject: line), let text = String(data: data, encoding: .utf8) { print(text) }
}
