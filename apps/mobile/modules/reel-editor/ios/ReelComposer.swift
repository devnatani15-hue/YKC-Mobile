import AVFoundation
import CoreImage
import UIKit

struct ReelClipInput {
  var url: URL
  var start: Double
  var end: Double
  var speed: Double
  var volume: Float
  var fit: Bool
}

struct ReelOverlayInput {
  var text: String
  var cx: Double
  var cy: Double
  var size: Double
  var angle: Double
  var color: UIColor
  var background: UIColor?
  var font: String
  var align: String
  var start: Double
  var end: Double?
}

struct ReelMusicInput {
  var url: URL
  var offset: Double
  var volume: Float
}

enum ReelError: Error {
  case unreadable
  case failed(Error?)
  case cancelled
}

/// One export: clips in a row on a fixed frame, text on top, music underneath.
final class ReelComposer {
  private let size: CGSize
  private let clips: [ReelClipInput]
  private let overlays: [ReelOverlayInput]
  private let music: ReelMusicInput?
  private let colors: [Double]?
  private var session: AVAssetExportSession?
  private var cancelled = false

  init(size: CGSize, clips: [ReelClipInput], overlays: [ReelOverlayInput], music: ReelMusicInput?, colors: [Double]?) {
    self.size = size
    self.clips = clips
    self.overlays = overlays
    self.music = music
    self.colors = colors?.count == 12 ? colors : nil
  }

  func cancel() {
    cancelled = true
    session?.cancelExport()
  }

  func export(to output: URL, onProgress: @escaping (Double) -> Void) async throws {
    let timescale: CMTimeScale = 600
    let composition = AVMutableComposition()
    guard let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      throw ReelError.failed(nil)
    }
    var sound: AVMutableCompositionTrack?
    let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: video)
    var places: [(from: CMTime, transform: CGAffineTransform)] = []
    let soundMix = AVMutableAudioMixInputParameters()
    var cursor = CMTime.zero

    for clip in clips {
      let asset = AVURLAsset(url: clip.url)
      guard let source = try await asset.loadTracks(withMediaType: .video).first else { throw ReelError.unreadable }
      let (natural, preferred, available) = try await source.load(.naturalSize, .preferredTransform, .timeRange)
      let wanted = CMTimeRange(
        start: CMTime(seconds: clip.start, preferredTimescale: timescale),
        end: CMTime(seconds: clip.end, preferredTimescale: timescale))
      let range = wanted.intersection(available)
      guard range.duration > .zero else { throw ReelError.unreadable }
      try video.insertTimeRange(range, of: source, at: cursor)
      let inserted = CMTimeRange(start: cursor, duration: range.duration)
      let length = CMTimeMultiplyByFloat64(range.duration, multiplier: 1 / clip.speed)

      if clip.volume > 0, let audio = try await asset.loadTracks(withMediaType: .audio).first {
        let audioRange = range.intersection(try await audio.load(.timeRange))
        if audioRange.duration > .zero {
          if sound == nil {
            sound = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
          }
          let at = cursor + (audioRange.start - range.start)
          try sound?.insertTimeRange(audioRange, of: audio, at: at)
          if clip.speed != 1 {
            sound?.scaleTimeRange(
              CMTimeRange(start: at, duration: audioRange.duration),
              toDuration: CMTimeMultiplyByFloat64(audioRange.duration, multiplier: 1 / clip.speed))
          }
        }
      }
      if clip.speed != 1 { video.scaleTimeRange(inserted, toDuration: length) }
      let place = placement(natural: natural, preferred: preferred, fit: clip.fit)
      layer.setTransform(place, at: cursor)
      places.append((cursor, place))
      soundMix.setVolume(clip.volume, at: cursor)
      cursor = cursor + length
    }

    var mix: [AVMutableAudioMixInputParameters] = []
    if let sound {
      soundMix.trackID = sound.trackID
      mix.append(soundMix)
    }
    if let music { try await add(music, to: composition, until: cursor).map { mix.append($0) } }

    let instruction = AVMutableVideoCompositionInstruction()
    instruction.timeRange = CMTimeRange(start: .zero, duration: cursor)
    instruction.backgroundColor = UIColor.black.cgColor
    instruction.layerInstructions = [layer]
    let frames = AVMutableVideoComposition()
    frames.renderSize = size
    frames.frameDuration = CMTime(value: 1, timescale: 30)
    frames.instructions = [instruction]
    // HDR clips are turned into standard colours so they look right everywhere.
    frames.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
    frames.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
    frames.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
    if let colors {
      frames.customVideoCompositorClass = ReelColorCompositor.self
      frames.instructions = [ReelColorInstruction(timeRange: instruction.timeRange, track: video.trackID, size: size, places: places, colors: colors)]
    }
    if !overlays.isEmpty { frames.animationTool = overlayTool(until: cursor.seconds) }

    guard let export = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else {
      throw ReelError.failed(nil)
    }
    export.outputURL = output
    export.outputFileType = .mp4
    export.shouldOptimizeForNetworkUse = true
    export.videoComposition = frames
    // About 5 Mbit/s, the same as on Android.
    export.fileLengthLimit = Int64(cursor.seconds * 5_200_000 / 8) + 500_000
    if !mix.isEmpty {
      let audioMix = AVMutableAudioMix()
      audioMix.inputParameters = mix
      export.audioMix = audioMix
    }
    session = export
    if cancelled { throw ReelError.cancelled }

    let ticker = Task {
      while !Task.isCancelled {
        onProgress(Double(export.progress))
        try? await Task.sleep(nanoseconds: 250_000_000)
      }
    }
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      export.exportAsynchronously { done.resume() }
    }
    ticker.cancel()
    session = nil
    if cancelled || export.status == .cancelled { throw ReelError.cancelled }
    if export.status != .completed { throw ReelError.failed(export.error) }
  }

  /// Turns the clip upright, then fills the frame (cropping) or fits inside it.
  private func placement(natural: CGSize, preferred: CGAffineTransform, fit: Bool) -> CGAffineTransform {
    let box = CGRect(origin: .zero, size: natural).applying(preferred)
    let upright = preferred.concatenating(CGAffineTransform(translationX: -box.minX, y: -box.minY))
    let across = size.width / box.width
    let down = size.height / box.height
    let scale = fit ? min(across, down) : max(across, down)
    return upright
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(
        translationX: (size.width - box.width * scale) / 2,
        y: (size.height - box.height * scale) / 2))
  }

  /// Repeats the song until the video ends.
  private func add(_ music: ReelMusicInput, to composition: AVMutableComposition, until end: CMTime) async throws -> AVMutableAudioMixInputParameters? {
    let asset = AVURLAsset(url: music.url)
    guard let source = try await asset.loadTracks(withMediaType: .audio).first else { throw ReelError.unreadable }
    let whole = try await source.load(.timeRange)
    let from = whole.start + CMTime(seconds: music.offset, preferredTimescale: 600)
    let part = CMTimeRange(start: from, end: whole.end)
    guard part.duration > .zero,
      let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { return nil }
    var cursor = CMTime.zero
    while cursor < end {
      let length = min(part.duration, end - cursor)
      try track.insertTimeRange(CMTimeRange(start: part.start, duration: length), of: source, at: cursor)
      cursor = cursor + length
    }
    let parameters = AVMutableAudioMixInputParameters(track: track)
    parameters.setVolume(music.volume, at: .zero)
    return parameters
  }

  private func overlayTool(until end: Double) -> AVVideoCompositionCoreAnimationTool {
    let frame = CGRect(origin: .zero, size: size)
    let parent = CALayer()
    let video = CALayer()
    for layer in [parent, video] { layer.frame = frame }
    parent.addSublayer(video)
    for overlay in overlays {
      let layer = CALayer()
      layer.frame = frame
      layer.contents = draw(overlay).cgImage
      let from = max(0, overlay.start)
      let until = min(end, overlay.end ?? end)
      if from >= end || until <= from { continue }
      if from > 0 || until < end {
        let show = CAKeyframeAnimation(keyPath: "opacity")
        show.values = [0, 1, 0]
        show.keyTimes = [0, NSNumber(value: from / end), NSNumber(value: until / end), 1]
        show.calculationMode = .discrete
        show.duration = end
        show.beginTime = AVCoreAnimationBeginTimeAtZero
        show.isRemovedOnCompletion = false
        show.fillMode = .both
        layer.add(show, forKey: "show")
      }
      parent.addSublayer(layer)
    }
    return AVVideoCompositionCoreAnimationTool(postProcessingAsVideoLayer: video, in: parent)
  }

  private func font(_ name: String, _ points: CGFloat) -> UIFont {
    let face = ["clean": "Poppins-Regular", "elegant": "Georgia-Bold", "typewriter": "Courier-Bold", "script": "SnellRoundhand-Bold"][name] ?? "Poppins-Bold"
    return UIFont(name: face, size: points) ?? .systemFont(ofSize: points, weight: name == "clean" ? .regular : .bold)
  }

  /// One text or sticker on a see-through picture the size of the frame. Mirrors overlay-text.tsx.
  func draw(_ overlay: ReelOverlayInput) -> UIImage {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = false
    return UIGraphicsImageRenderer(size: size, format: format).image { context in
      let points = overlay.size * size.width
      let paragraph = NSMutableParagraphStyle()
      paragraph.alignment = overlay.align == "left" ? .left : overlay.align == "right" ? .right : .center
      paragraph.minimumLineHeight = points * 1.3
      paragraph.maximumLineHeight = points * 1.3
      var attributes: [NSAttributedString.Key: Any] = [.font: font(overlay.font, points), .foregroundColor: overlay.color, .paragraphStyle: paragraph]
      if overlay.background == nil {
        let shadow = NSShadow()
        shadow.shadowColor = UIColor.black.withAlphaComponent(0.6)
        shadow.shadowBlurRadius = points * 0.12
        shadow.shadowOffset = CGSize(width: 0, height: points * 0.03)
        attributes[.shadow] = shadow
      }
      let padding = points * 0.35
      let text = NSAttributedString(string: overlay.text, attributes: attributes)
      let limit = CGSize(width: size.width * 0.86 - padding * 2, height: size.height * 4)
      let needed = text.boundingRect(with: limit, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
      let box = CGRect(x: -ceil(needed.width) / 2, y: -ceil(needed.height) / 2, width: ceil(needed.width), height: ceil(needed.height))
      context.cgContext.translateBy(x: overlay.cx * size.width, y: overlay.cy * size.height)
      context.cgContext.rotate(by: overlay.angle * .pi / 180)
      if let background = overlay.background {
        background.setFill()
        UIBezierPath(roundedRect: box.insetBy(dx: -padding, dy: -padding * 0.5), cornerRadius: points * 0.3).fill()
      }
      text.draw(with: box, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
    }
  }
}

/// What the colour compositor needs to draw any moment of the reel.
final class ReelColorInstruction: NSObject, AVVideoCompositionInstructionProtocol {
  let timeRange: CMTimeRange
  let enablePostProcessing = true
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid
  let track: CMPersistentTrackID
  let size: CGSize
  let places: [(from: CMTime, transform: CGAffineTransform)]
  let colors: [Double]

  init(timeRange: CMTimeRange, track: CMPersistentTrackID, size: CGSize, places: [(from: CMTime, transform: CGAffineTransform)], colors: [Double]) {
    self.timeRange = timeRange
    self.track = track
    self.size = size
    self.places = places
    self.colors = colors
    requiredSourceTrackIDs = [NSNumber(value: track)]
  }
}

/// Places each clip on the frame and applies the filter's colour matrix.
final class ReelColorCompositor: NSObject, AVVideoCompositing {
  private static let bgra: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
  let sourcePixelBufferAttributes: [String: Any]? = ReelColorCompositor.bgra
  let requiredPixelBufferAttributesForRenderContext: [String: Any] = ReelColorCompositor.bgra
  // No colour management: the matrix works on the stored values, as the preview does.
  private let context = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull()])

  func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}

  func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
    guard let plan = request.videoCompositionInstruction as? ReelColorInstruction, let output = request.renderContext.newPixelBuffer() else {
      request.finish(with: ReelError.failed(nil))
      return
    }
    let frame = CGRect(origin: .zero, size: plan.size)
    var picture = CIImage(color: .black).cropped(to: frame)
    if let source = request.sourceFrame(byTrackID: plan.track) {
      let place = plan.places.last { $0.from <= request.compositionTime }?.transform ?? .identity
      // Core Image counts up from the bottom; the transform counts down from the top.
      let image = CIImage(cvPixelBuffer: source, options: [.colorSpace: NSNull()])
      let height = image.extent.height
      let flipIn = CGAffineTransform(scaleX: 1, y: -1).concatenating(CGAffineTransform(translationX: 0, y: height))
      let flipOut = CGAffineTransform(scaleX: 1, y: -1).concatenating(CGAffineTransform(translationX: 0, y: plan.size.height))
      picture = image.transformed(by: flipIn.concatenating(place).concatenating(flipOut)).composited(over: picture).cropped(to: frame)
    }
    let c = plan.colors
    let row = { (i: Int) in CIVector(x: c[i * 4], y: c[i * 4 + 1], z: c[i * 4 + 2], w: 0) }
    let filtered = picture.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": row(0), "inputGVector": row(1), "inputBVector": row(2),
      "inputBiasVector": CIVector(x: c[3], y: c[7], z: c[11], w: 0),
    ])
    context.render(filtered, to: output, bounds: frame, colorSpace: nil)
    request.finish(withComposedVideoFrame: output)
  }
}

enum ReelMedia {
  static func info(_ url: URL) async throws -> (duration: Double, width: Double, height: Double, hasVideo: Bool) {
    let asset = AVURLAsset(url: url)
    let duration = try await asset.load(.duration).seconds
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
      return (duration, 0, 0, false)
    }
    let (natural, transform) = try await track.load(.naturalSize, .preferredTransform)
    let box = CGRect(origin: .zero, size: natural).applying(transform)
    return (duration, box.width, box.height, true)
  }

  static func frames(_ url: URL, times: [Double], maxSide: Double, folder: URL) async throws -> [URL] {
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: maxSide, height: maxSide)
    generator.requestedTimeToleranceBefore = CMTime(seconds: 0.1, preferredTimescale: 600)
    generator.requestedTimeToleranceAfter = CMTime(seconds: 0.1, preferredTimescale: 600)
    var files: [URL] = []
    for time in times {
      let image = try await generator.image(at: CMTime(seconds: time, preferredTimescale: 600)).image
      let file = folder.appendingPathComponent("\(UUID().uuidString).jpg")
      guard let data = UIImage(cgImage: image).jpegData(compressionQuality: 0.86) else { throw ReelError.unreadable }
      try data.write(to: file)
      files.append(file)
    }
    return files
  }
}
