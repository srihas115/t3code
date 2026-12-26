internal import UIKit

final class TitleMenuTapArea: UIView {
  static func install(in bar: UINavigationBar) {
    guard !bar.subviews.contains(where: { $0 is TitleMenuTapArea }) else { return }
    let area = TitleMenuTapArea(frame: bar.bounds)
    area.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    bar.addSubview(area)
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { area.dump() }
  }

  private var mode: String { UserDefaults.standard.string(forKey: "T3ProbeMode") ?? "forward" }

  private func label(in view: UIView, text: String) -> UILabel? {
    if view === self { return nil }
    if let label = view as? UILabel, label.text == text, !label.isHidden { return label }
    for child in view.subviews { if let found = label(in: child, text: text) { return found } }
    return nil
  }

  private func control() -> UIControl? {
    guard let bar = superview as? UINavigationBar, let title = bar.topItem?.title,
      let label = label(in: bar, text: title) else { return nil }
    var next: UIView? = label
    while let view = next, view !== bar {
      if let control = view as? UIControl { return control }
      next = view.superview
    }
    return nil
  }

  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    guard let bar = superview as? UINavigationBar, bar.topItem?.titleMenuProvider != nil,
      let control = control() else { return nil }
    let frame = convert(control.bounds, from: control)
    let rect = CGRect(x: frame.minX, y: frame.minY - 4, width: max(frame.width, 131), height: 44)
    guard rect.contains(point) else { return nil }
    send("hit \(mode) \(point) frame \(frame)")
    return mode == "forward" ? control : self
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
    if #available(iOS 17.4, *) { control()?.performPrimaryAction() }
  }

  private func dump() {
    guard let bar = superview else { return }
    var lines: [String] = []
    func walk(_ view: UIView, _ depth: Int) {
      let frame = view.convert(view.bounds, to: nil)
      var line = String(repeating: "  ", count: depth) + "\(type(of: view)) \(frame) ui=\(view.isUserInteractionEnabled) hidden=\(view.isHidden) alpha=\(view.alpha)"
      if let label = view as? UILabel { line += " text=\(label.text ?? "")" }
      if let control = view as? UIControl {
        line += " CONTROL menuPrimary=\(control.showsMenuAsPrimaryAction) ctx=\(control.isContextMenuInteractionEnabled)"
      }
      if !view.interactions.isEmpty { line += " interactions=\(view.interactions.map { "\(type(of: $0))" })" }
      if let gestures = view.gestureRecognizers { line += " gestures=\(gestures.map { "\(type(of: $0))" })" }
      lines.append(line)
      view.subviews.forEach { walk($0, depth + 1) }
    }
    walk(bar, 0)
    send(lines.joined(separator: "\n"))
  }

  private func send(_ text: String) {
    NSLog("T3PROBE %@", text)
    guard let base = UserDefaults.standard.string(forKey: "T3ProbeURL"), let url = URL(string: base) else { return }
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.httpBody = Data(text.utf8)
    URLSession.shared.dataTask(with: request).resume()
  }
}
