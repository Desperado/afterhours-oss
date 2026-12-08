import AVFoundation
import CoreMIDI
import WebKit

final class StudioMIDI: NSObject, WKScriptMessageHandlerWithReply {
    weak var web: WKWebView?
    private let home: URL
    private var client = MIDIClientRef()
    private var input = MIDIPortRef()
    private var output = MIDIPortRef()
    private var sources: [MIDIEndpointRef: String] = [:]
    private var destinations: [String: MIDIEndpointRef] = [:]
    private var ports: [[String: String]] = []

    init(home: URL) { self.home = home }

    deinit { if client != 0 { MIDIClientDispose(client) } }

    private func check(_ status: OSStatus) throws {
        if status != noErr { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }

    private func connect() throws {
        if client != 0 { return }
        do {
            try check(MIDIClientCreateWithBlock("Afterhours" as CFString, &client) { [weak self] _ in
                DispatchQueue.main.async { self?.refresh() }
            })
            try check(MIDIOutputPortCreate(client, "Studio out" as CFString, &output))
            try check(MIDIInputPortCreateWithBlock(client, "Studio in" as CFString, &input) { [weak self] list, context in
                guard let context else { return }
                let source = MIDIEndpointRef(UInt(bitPattern: context))
                let bytes = list.unsafeSequence().flatMap { $0.bytes() }
                DispatchQueue.main.async {
                    guard let self, let id = self.sources[source] else { return }
                    self.deliver("window.afterhoursCoreMIDI?.receive(id, bytes)", ["id": id, "bytes": bytes])
                }
            })
            refresh()
        } catch {
            if client != 0 { MIDIClientDispose(client) }
            client = 0
            throw error
        }
    }

    private func deliver(_ script: String, _ arguments: [String: Any]) {
        guard let web, let url = web.url, url.scheme == home.scheme, url.host == home.host,
              url.port == home.port else { return }
        web.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page, completionHandler: nil)
    }

    private func string(_ object: MIDIObjectRef, _ key: CFString) -> String? {
        var property: Unmanaged<CFString>?
        guard object != 0, MIDIObjectGetStringProperty(object, key, &property) == noErr else { return nil }
        return property?.takeRetainedValue() as String?
    }

    private func refresh() {
        guard client != 0 else { return }
        var available: [MIDIEndpointRef: String] = [:]
        var outputs: [String: MIDIEndpointRef] = [:]
        var list: [[String: String]] = []
        for isInput in [true, false] {
            for index in 0..<(isInput ? MIDIGetNumberOfSources() : MIDIGetNumberOfDestinations()) {
                let endpoint = isInput ? MIDIGetSource(index) : MIDIGetDestination(index)
                var uid: Int32 = 0, offline: Int32 = 0
                guard endpoint != 0, MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyUniqueID, &uid) == noErr else { continue }
                MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyOffline, &offline)
                guard offline == 0 else { continue }
                let id = String(uid), type = isInput ? "input" : "output"
                if isInput {
                    if sources[endpoint] == nil && MIDIPortConnectSource(input, endpoint, UnsafeMutableRawPointer(bitPattern: UInt(endpoint))) != noErr { continue }
                    available[endpoint] = id
                } else {
                    outputs[id] = endpoint
                }
                var entity = MIDIEntityRef(), device = MIDIDeviceRef()
                MIDIEndpointGetEntity(endpoint, &entity)
                if entity != 0 { MIDIEntityGetDevice(entity, &device) }
                let name = string(endpoint, kMIDIPropertyDisplayName) ?? string(endpoint, kMIDIPropertyName) ?? "MIDI " + type
                let maker = string(endpoint, kMIDIPropertyManufacturer) ?? string(device, kMIDIPropertyManufacturer) ?? ""
                list.append(["id": id, "type": type, "name": name, "manufacturer": maker])
            }
        }
        for source in sources.keys where available[source] == nil { MIDIPortDisconnectSource(input, source) }
        sources = available
        destinations = outputs
        if list != ports {
            ports = list
            deliver("window.afterhoursCoreMIDI?.ports(list)", ["list": list])
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == home.scheme, origin.host == home.host,
              origin.port == home.port, let body = message.body as? [String: Any] else {
            replyHandler(nil, "Invalid studio MIDI request"); return
        }
        do {
            if body["op"] as? String == "connect" {
                try connect()
                replyHandler(ports, nil); return
            }
            guard let id = body["id"] as? String, let endpoint = destinations[id] else {
                replyHandler(nil, "MIDI device disconnected"); return
            }
            switch body["op"] as? String {
            case "send":
                guard let bytes = body["bytes"] as? [UInt8], !bytes.isEmpty, bytes.count <= 65535,
                      let delay = body["delay"] as? Double, delay.isFinite, (0...60000).contains(delay) else {
                    replyHandler(nil, "Invalid MIDI packet"); return
                }
                let list = MIDIPacketList.Builder(byteSize: bytes.count + MemoryLayout<MIDIPacketList>.size)
                let time = delay == 0 ? 0 : mach_absolute_time() + AVAudioTime.hostTime(forSeconds: delay / 1000)
                guard list.append(timestamp: time, data: bytes) != nil else {
                    replyHandler(nil, "MIDI packet too large"); return
                }
                try check(list.withUnsafePointer { MIDISend(output, endpoint, $0) })
            case "clear": try check(MIDIFlushOutput(endpoint))
            default: replyHandler(nil, "Unknown MIDI request"); return
            }
            replyHandler(nil, nil)
        } catch { replyHandler(nil, "CoreMIDI: " + error.localizedDescription) }
    }
}
