import UIKit

/// Actor-isolated image loader providing memory + disk caching and request
/// de-duplication. Shared singleton; safe to call from any task.
actor ImageLoader {
    static let shared = ImageLoader()

    private let memoryCache = NSCache<NSURL, UIImage>()
    private let diskURL: URL
    private let fileManager = FileManager.default
    /// In-flight tasks keyed by URL so concurrent requests share one fetch.
    private var inFlight: [URL: Task<UIImage?, Never>] = [:]

    private init() {
        memoryCache.countLimit = 250
        memoryCache.totalCostLimit = 64 * 1024 * 1024 // ~64 MB
        let caches = fileManager.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        diskURL = caches.appendingPathComponent("ImageCache", isDirectory: true)
        try? fileManager.createDirectory(at: diskURL, withIntermediateDirectories: true)
    }

    /// Returns an image from the memory cache only (synchronous fast-path).
    func cachedImage(for url: URL) -> UIImage? {
        memoryCache.object(forKey: url as NSURL)
    }

    /// Returns an image, checking memory -> disk -> network in order.
    func image(for url: URL) async -> UIImage? {
        if let memory = memoryCache.object(forKey: url as NSURL) { return memory }

        if let diskImage = loadFromDisk(url) {
            memoryCache.setObject(diskImage, forKey: url as NSURL, cost: cost(of: diskImage))
            return diskImage
        }

        if let existing = inFlight[url] { return await existing.value }

        let task = Task<UIImage?, Never> { [weak self] in
            guard let self else { return nil }
            return await self.download(url)
        }
        inFlight[url] = task
        let result = await task.value
        inFlight[url] = nil
        return result
    }

    // MARK: - Private

    private func download(_ url: URL) async -> UIImage? {
        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            guard
                let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                let image = UIImage(data: data)
            else { return nil }
            memoryCache.setObject(image, forKey: url as NSURL, cost: data.count)
            saveToDisk(data, for: url)
            return image
        } catch {
            return nil
        }
    }

    private func diskPath(for url: URL) -> URL {
        // Stable filename derived from the URL hash.
        let name = String(url.absoluteString.hashValue, radix: 16)
        return diskURL.appendingPathComponent(name)
    }

    private func loadFromDisk(_ url: URL) -> UIImage? {
        let path = diskPath(for: url)
        guard let data = try? Data(contentsOf: path) else { return nil }
        return UIImage(data: data)
    }

    private func saveToDisk(_ data: Data, for url: URL) {
        try? data.write(to: diskPath(for: url), options: .atomic)
    }

    private func cost(of image: UIImage) -> Int {
        Int(image.size.width * image.size.height * 4)
    }
}
