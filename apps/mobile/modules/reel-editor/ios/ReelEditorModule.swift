import ExpoModulesCore

struct ClipSpec: Record {
  @Field var uri: URL = URL(fileURLWithPath: "")
  @Field var start: Double = 0
  @Field var end: Double = 0
  @Field var speed: Double = 1
  @Field var volume: Double = 1
  @Field var fit: String = "fill"
}

struct OverlaySpec: Record {
  @Field var text: String = ""
  @Field var cx: Double = 0.5
  @Field var cy: Double = 0.5
  @Field var size: Double = 0.08
  @Field var angle: Double = 0
  @Field var color: UIColor = .white
  @Field var background: UIColor?
  @Field var boxOpacity: Double = 1
  @Field var font: String = "classic"
  @Field var align: String = "center"
  @Field var start: Double = 0
  @Field var end: Double?
}

struct MusicSpec: Record {
  @Field var uri: URL = URL(fileURLWithPath: "")
  @Field var offset: Double = 0
  @Field var volume: Double = 1
}

struct ReelSpec: Record {
  @Field var width: Int = 720
  @Field var height: Int = 1280
  @Field var clips: [ClipSpec] = []
  @Field var overlays: [OverlaySpec] = []
  @Field var music: MusicSpec?
  @Field var colors: [Double]?
}

public final class ReelEditorModule: Module {
  private var running: ReelComposer?

  private func folder() throws -> URL {
    let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let folder = caches.appendingPathComponent("reels", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
  }

  public func definition() -> ModuleDefinition {
    Name("ReelEditor")
    Events("onProgress")
    // Goes up with VERSION in index.ts when the app needs newer native code.
    Constant("version") { 2 }

    AsyncFunction("probe") { (uri: URL) async throws -> [String: Any] in
      do {
        let info = try await ReelMedia.info(uri)
        return ["duration": info.duration, "width": info.width, "height": info.height, "hasVideo": info.hasVideo]
      } catch {
        throw Exception(name: "ReelOpen", description: "This file couldn’t be opened on your phone.", code: "ERR_REEL_OPEN")
      }
    }

    AsyncFunction("frames") { (uri: URL, times: [Double], maxSide: Double) async throws -> [String] in
      do {
        return try await ReelMedia.frames(uri, times: times, maxSide: maxSide, folder: self.folder()).map(\.absoluteString)
      } catch {
        throw Exception(name: "ReelFrame", description: "A picture couldn’t be taken from this video.", code: "ERR_REEL_FRAME")
      }
    }

    AsyncFunction("exportReel") { (spec: ReelSpec) async throws -> String in
      if self.running != nil {
        throw Exception(name: "ReelBusy", description: "Another video is still being created.", code: "ERR_REEL_BUSY")
      }
      let composer = ReelComposer(
        size: CGSize(width: spec.width, height: spec.height),
        clips: spec.clips.map { ReelClipInput(url: $0.uri, start: $0.start, end: $0.end, speed: $0.speed, volume: Float($0.volume), fit: $0.fit == "fit") },
        overlays: spec.overlays.map {
          ReelOverlayInput(
            text: $0.text, cx: $0.cx, cy: $0.cy, size: $0.size, angle: $0.angle, color: $0.color,
            background: $0.background?.withAlphaComponent($0.boxOpacity), font: $0.font, align: $0.align, start: $0.start, end: $0.end)
        },
        music: spec.music.map { ReelMusicInput(url: $0.uri, offset: $0.offset, volume: Float($0.volume)) },
        colors: spec.colors)
      self.running = composer
      defer { self.running = nil }
      let output = try self.folder().appendingPathComponent("\(UUID().uuidString).mp4")
      do {
        try await composer.export(to: output) { [weak self] progress in
          self?.sendEvent("onProgress", ["progress": progress])
        }
        return output.absoluteString
      } catch ReelError.cancelled {
        try? FileManager.default.removeItem(at: output)
        throw Exception(name: "ReelCancelled", description: "Cancelled", code: "ERR_REEL_CANCELLED")
      } catch {
        try? FileManager.default.removeItem(at: output)
        throw Exception(name: "ReelExport", description: "The video couldn’t be created. Please try again.", code: "ERR_REEL_EXPORT")
      }
    }

    AsyncFunction("cancel") { self.running?.cancel() }

    OnDestroy { self.running?.cancel() }
  }
}
