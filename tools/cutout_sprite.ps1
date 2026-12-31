<#
.SYNOPSIS
    Cut out white background from VN sprites (exterior BFS flood-fill + safe defringe + exact padding).
    Вырезка белого фона для VN-спрайтов (внешний BFS flood-fill, бережный defringe, точные отступы).

.DESCRIPTION
    Removes connected white/light-gray (or already transparent) exterior background from image edges
    without punching holes inside closed white areas (white fur, shirts, eyes).
    For closed background pockets (e.g., between an arm and torso), pass manual seed coordinates
    via -ExtraSeeds or -SeedFile.
    Always outputs a 32-bit ARGB PNG via atomic temp-file replacement.

    Удаляет связанный белый/светлый (или уже прозрачный) внешний фон от краёв изображения,
    не задевая белый мех/рубашку/глаза внутри контура. Замкнутые карманы фона (между рукой
    и корпусом) можно безопасно указать вручную через -ExtraSeeds или -SeedFile.
    Примечание: для thigh-up / waist-up спрайтов в VN часто нужен -PadBottom 0.
    WebP не поддерживается встроенным System.Drawing (сначала конвертируйте в PNG/JPG).

.PARAMETER InputPath
    Source image file path (PNG, JPG, BMP, GIF, TIFF).
.PARAMETER OutputPath
    Destination PNG file path (parent directory is created automatically).
.PARAMETER Threshold
    RGB threshold (0..255) considered background when R, G, and B are all >= Threshold. Default: 242.
.PARAMETER PadBottom
    Exact bottom padding in pixels below silhouette (0..4096). Use 0 for thigh-up/waist-up sprites. Default: 16.
.PARAMETER PadSide
    Exact left/right padding in pixels around silhouette (0..4096). Default: 12.
.PARAMETER PadTop
    Exact top padding in pixels (0..4096). Defaults to PadSide when omitted (-1).
.PARAMETER PadBottomPct
    Optional bottom padding as a percentage (0..100) of silhouette height (overrides PadBottom when > 0)
    to keep foot-line proportions consistent across emotions with different resolutions.
.PARAMETER CanvasW
    Optional uniform output canvas width (requires CanvasH > 0). Centers sprite horizontally.
.PARAMETER CanvasH
    Optional uniform output canvas height (requires CanvasW > 0). Aligns padded cutout to bottom edge.
.PARAMETER ExtraSeeds
    Optional manual seed coordinates for closed background pockets: "x,y;x,y".
.PARAMETER SeedFile
    Optional text file with one "x,y" seed coordinate per line (# comments allowed).
.PARAMETER PreviewDark
    Optional output path to save a PNG preview composited over dark slate (#1E222B) to inspect edges.
.PARAMETER NoDefringe
    Disable 1px edge softening / color decontamination.
.PARAMETER IgnoreSpecks
    Ignore tiny isolated noise specks (< 4 connected opaque pixels) when computing the crop bounding box.
.PARAMETER AllowEmpty
    Do not fail with exit code 1 if the resulting image is completely transparent.
.PARAMETER PreserveDpi
    Copy source horizontal/vertical DPI resolution metadata to the output PNG.

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\cutout_sprite.ps1 -InputPath "in.jpg" -OutputPath "out.png"
.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\cutout_sprite.ps1 -InputPath "in.png" -OutputPath "out.png" -Threshold 240 -PadBottom 0 -PreviewDark "preview_dark.png"
.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\cutout_sprite.ps1 -InputPath "in.jpg" -OutputPath "out.png" -ExtraSeeds "210,430;580,450" -IgnoreSpecks
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)][string]$InputPath,
    [Parameter(Mandatory = $true, Position = 1)][string]$OutputPath,
    [ValidateRange(0, 255)][int]$Threshold = 242,
    [ValidateRange(0, 4096)][int]$PadBottom = 16,
    [ValidateRange(0, 4096)][int]$PadSide = 12,
    [ValidateRange(-1, 4096)][int]$PadTop = -1,
    [ValidateRange(0, 100)][double]$PadBottomPct = 0,
    [ValidateRange(0, 16384)][int]$CanvasW = 0,
    [ValidateRange(0, 16384)][int]$CanvasH = 0,
    [string]$ExtraSeeds = '',
    [string]$SeedFile = '',
    [string]$PreviewDark = '',
    [switch]$NoDefringe,
    [switch]$IgnoreSpecks,
    [switch]$AllowEmpty,
    [switch]$PreserveDpi
)

$ErrorActionPreference = 'Stop'

function Resolve-FullOutputPath {
    param([Parameter(Mandatory = $true)][string]$RawPath)
    $resolved = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($RawPath)
    if (Test-Path -LiteralPath $resolved -PathType Container) {
        throw "Output path points to an existing directory, not a file: $resolved"
    }
    return $resolved
}

function Ensure-ParentDirectory {
    param([Parameter(Mandatory = $true)][string]$FilePath)
    $dir = [System.IO.Path]::GetDirectoryName($FilePath)
    if ($dir -and -not (Test-Path -LiteralPath $dir -PathType Container)) {
        [System.IO.Directory]::CreateDirectory($dir) | Out-Null
    }
}

function Parse-SeedString {
    param([string]$Text)
    $list = New-Object 'System.Collections.Generic.List[int]'
    if ([string]::IsNullOrWhiteSpace($Text)) { return ,$list }
    $parts = $Text -split '[;\r\n]+'
    foreach ($part in $parts) {
        $line = ($part -replace '#.*$', '').Trim()
        if (-not $line) { continue }
        $xy = $line -split '[\s,:]+'
        if ($xy.Count -lt 2) {
            throw "Invalid seed coordinate '$line'. Expected 'x,y'."
        }
        $sx = 0; $sy = 0
        if (-not [int]::TryParse($xy[0], [ref]$sx) -or -not [int]::TryParse($xy[1], [ref]$sy)) {
            throw "Seed coordinate must contain integers: '$line'."
        }
        $list.Add($sx)
        $list.Add($sy)
    }
    return ,$list
}

function Test-IsWebPFile {
    param([Parameter(Mandatory = $true)][string]$FilePath)
    $fs = [System.IO.File]::OpenRead($FilePath)
    try {
        if ($fs.Length -lt 12) { return $false }
        $header = New-Object byte[] 12
        $read = $fs.Read($header, 0, 12)
        if ($read -lt 12) { return $false }
        $riff = [System.Text.Encoding]::ASCII.GetString($header, 0, 4)
        $webp = [System.Text.Encoding]::ASCII.GetString($header, 8, 4)
        return ($riff -eq 'RIFF' -and $webp -eq 'WEBP')
    } finally {
        $fs.Dispose()
    }
}

function Move-TempFileAtomic {
    param(
        [Parameter(Mandatory = $true)][string]$TempPath,
        [Parameter(Mandatory = $true)][string]$DestPath
    )
    if (Test-Path -LiteralPath $DestPath -PathType Leaf) {
        try {
            [System.IO.File]::Replace($TempPath, $DestPath, $null, $true)
            return
        } catch {
            [System.IO.File]::Delete($DestPath)
        }
    }
    [System.IO.File]::Move($TempPath, $DestPath)
}

Add-Type -AssemblyName System.Drawing

if (-not ([System.Management.Automation.PSTypeName]'SpriteCutout').Type) {
$cs = @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public sealed class SpriteCutoutResult {
    public int Width;
    public int Height;
    public int SilhouetteWidth;
    public int SilhouetteHeight;
    public int RemovedPixels;
    public int IgnoredSpeckPixels;
    public bool Empty;
}

public static class SpriteCutout {
    private const int ExifOrientationId = 0x0112;
    private const int AlphaOpaqueThreshold = 20;

    private static void ApplyExifOrientation(Image img) {
        int[] ids = img.PropertyIdList;
        bool hasOrientation = false;
        for (int i = 0; i < ids.Length; i++) {
            if (ids[i] == ExifOrientationId) { hasOrientation = true; break; }
        }
        if (!hasOrientation) return;

        PropertyItem prop = img.GetPropertyItem(ExifOrientationId);
        if (prop == null || prop.Value == null || prop.Value.Length < 2) return;
        int orientation = BitConverter.ToUInt16(prop.Value, 0);
        RotateFlipType rft = RotateFlipType.RotateNoneFlipNone;
        switch (orientation) {
            case 2: rft = RotateFlipType.RotateNoneFlipX; break;
            case 3: rft = RotateFlipType.Rotate180FlipNone; break;
            case 4: rft = RotateFlipType.Rotate180FlipX; break;
            case 5: rft = RotateFlipType.Rotate90FlipX; break;
            case 6: rft = RotateFlipType.Rotate90FlipNone; break;
            case 7: rft = RotateFlipType.Rotate270FlipX; break;
            case 8: rft = RotateFlipType.Rotate270FlipNone; break;
        }
        if (rft != RotateFlipType.RotateNoneFlipNone) {
            img.RotateFlip(rft);
            try { img.RemovePropertyItem(ExifOrientationId); } catch { }
        }
    }

    private static Bitmap CopyToArgb32(Bitmap src) {
        Bitmap dst = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppArgb);
        dst.SetResolution(96f, 96f);
        using (Graphics g = Graphics.FromImage(dst)) {
            g.CompositingMode = CompositingMode.SourceCopy;
            g.InterpolationMode = InterpolationMode.NearestNeighbor;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.SmoothingMode = SmoothingMode.None;
            g.Clear(Color.Transparent);
            g.DrawImage(src,
                new Rectangle(0, 0, src.Width, src.Height),
                0, 0, src.Width, src.Height,
                GraphicsUnit.Pixel);
        }
        return dst;
    }

    private static void SavePreviewOnDark(Bitmap sprite, string previewTempPath) {
        using (Bitmap prev = new Bitmap(sprite.Width, sprite.Height, PixelFormat.Format32bppArgb)) {
            using (Graphics g = Graphics.FromImage(prev)) {
                g.Clear(Color.FromArgb(255, 30, 34, 43));
                g.CompositingMode = CompositingMode.SourceOver;
                g.InterpolationMode = InterpolationMode.NearestNeighbor;
                g.PixelOffsetMode = PixelOffsetMode.Half;
                g.DrawImage(sprite, 0, 0, sprite.Width, sprite.Height);
            }
            prev.Save(previewTempPath, ImageFormat.Png);
        }
    }

    private static bool[] BuildSpeckMask(byte[] buf, int w, int h, int stride, out int speckCount, out int keptCount) {
        int total = w * h;
        bool[] seen = new bool[total];
        bool[] isSpeck = new bool[total];
        int[] dx = { -1, 1, 0, 0 };
        int[] dy = { 0, 0, -1, 1 };
        Queue<int> q = new Queue<int>();
        List<int> comp = new List<int>();
        speckCount = 0;
        keptCount = 0;

        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int start = y * w + x;
                if (seen[start]) continue;
                if (buf[y * stride + x * 4 + 3] <= AlphaOpaqueThreshold) {
                    seen[start] = true;
                    continue;
                }
                comp.Clear();
                q.Clear();
                seen[start] = true;
                q.Enqueue(start);
                comp.Add(start);

                while (q.Count > 0) {
                    int k = q.Dequeue();
                    int cx = k % w;
                    int cy = k / w;
                    for (int d = 0; d < 4; d++) {
                        int nx = cx + dx[d];
                        int ny = cy + dy[d];
                        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                        int nk = ny * w + nx;
                        if (seen[nk]) continue;
                        if (buf[ny * stride + nx * 4 + 3] <= AlphaOpaqueThreshold) {
                            seen[nk] = true;
                            continue;
                        }
                        seen[nk] = true;
                        q.Enqueue(nk);
                        comp.Add(nk);
                    }
                }

                if (comp.Count < 4) {
                    for (int i = 0; i < comp.Count; i++) isSpeck[comp[i]] = true;
                    speckCount += comp.Count;
                } else {
                    keptCount += comp.Count;
                }
            }
        }
        return isSpeck;
    }

    public static SpriteCutoutResult Run(
        string inPath,
        string outTempPath,
        int threshold,
        int padBottom,
        int padSide,
        int padTop,
        double padBottomPct,
        int canvasW,
        int canvasH,
        int[] extraSeedsXY,
        bool defringe,
        bool ignoreSpecks,
        bool allowEmpty,
        bool preserveDpi,
        string previewTempPath
    ) {
        if ((canvasW > 0 && canvasH <= 0) || (canvasH > 0 && canvasW <= 0)) {
            throw new ArgumentException("Both -CanvasW and -CanvasH must be specified (> 0).");
        }

        float srcDpiX = 96f;
        float srcDpiY = 96f;
        Bitmap work = null;

        try {
            using (Bitmap srcBmp = new Bitmap(inPath)) {
                ApplyExifOrientation(srcBmp);
                srcDpiX = srcBmp.HorizontalResolution > 0 ? srcBmp.HorizontalResolution : 96f;
                srcDpiY = srcBmp.VerticalResolution > 0 ? srcBmp.VerticalResolution : 96f;
                work = CopyToArgb32(srcBmp);
            }

            int w = work.Width;
            int h = work.Height;
            bool[] visited = new bool[w * h];
            Queue<int> q = new Queue<int>();
            int removed = 0;

            Rectangle rect = new Rectangle(0, 0, w, h);
            BitmapData data = work.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            byte[] buf;
            int stride = data.Stride;
            int minX = w, minY = h, maxX = -1, maxY = -1;
            int speckPixels = 0;

            try {
                buf = new byte[stride * h];
                Marshal.Copy(data.Scan0, buf, 0, buf.Length);

                // Seed 4-connected BFS from exterior borders (safe for white fur/clothing inside outline)
                for (int x = 0; x < w; x++) {
                    EnqueueIfBg(x, 0, w, h, stride, buf, threshold, visited, q);
                    if (h > 1) EnqueueIfBg(x, h - 1, w, h, stride, buf, threshold, visited, q);
                }
                for (int y = 1; y < h - 1; y++) {
                    EnqueueIfBg(0, y, w, h, stride, buf, threshold, visited, q);
                    if (w > 1) EnqueueIfBg(w - 1, y, w, h, stride, buf, threshold, visited, q);
                }

                // Optional manual seeds for closed background pockets (between arm and body, etc.)
                if (extraSeedsXY != null && extraSeedsXY.Length >= 2) {
                    for (int i = 0; i + 1 < extraSeedsXY.Length; i += 2) {
                        EnqueueIfBg(extraSeedsXY[i], extraSeedsXY[i + 1], w, h, stride, buf, threshold, visited, q);
                    }
                }

                while (q.Count > 0) {
                    int k = q.Dequeue();
                    int x = k % w;
                    int y = k / w;
                    int idx = y * stride + x * 4;
                    if (buf[idx + 3] != 0) removed++;
                    buf[idx + 3] = 0;

                    EnqueueIfBg(x + 1, y, w, h, stride, buf, threshold, visited, q);
                    EnqueueIfBg(x - 1, y, w, h, stride, buf, threshold, visited, q);
                    EnqueueIfBg(x, y + 1, w, h, stride, buf, threshold, visited, q);
                    EnqueueIfBg(x, y - 1, w, h, stride, buf, threshold, visited, q);
                }

                // Gentle 1px edge defringe + subtle color decontamination (skips interior white fur)
                if (defringe) {
                    int defringeLow = Math.Max(0, threshold - 28);
                    int span = Math.Max(1, threshold - defringeLow);
                    int[] dx = { -1, 1, 0, 0 };
                    int[] dy = { 0, 0, -1, 1 };
                    byte[] rgbCopy = new byte[buf.Length];
                    Buffer.BlockCopy(buf, 0, rgbCopy, 0, buf.Length);

                    for (int y = 0; y < h; y++) {
                        for (int x = 0; x < w; x++) {
                            int k = y * w + x;
                            if (visited[k]) continue;

                            bool nearBg = false;
                            int sumR = 0, sumG = 0, sumB = 0, innerCount = 0;

                            for (int d = 0; d < 4; d++) {
                                int nx = x + dx[d];
                                int ny = y + dy[d];
                                if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                                int nk = ny * w + nx;
                                if (visited[nk]) {
                                    nearBg = true;
                                } else {
                                    int nIdx = ny * stride + nx * 4;
                                    if (rgbCopy[nIdx + 3] > AlphaOpaqueThreshold) {
                                        sumB += rgbCopy[nIdx];
                                        sumG += rgbCopy[nIdx + 1];
                                        sumR += rgbCopy[nIdx + 2];
                                        innerCount++;
                                    }
                                }
                            }
                            if (!nearBg) continue;

                            int idx = y * stride + x * 4;
                            int a = buf[idx + 3];
                            if (a <= AlphaOpaqueThreshold) continue;

                            int b = rgbCopy[idx], g = rgbCopy[idx + 1], r = rgbCopy[idx + 2];
                            int minC = Math.Min(r, Math.Min(g, b));
                            if (minC < defringeLow) continue;

                            double frac = (double)(minC - defringeLow) / (double)span;
                            if (frac < 0.0) frac = 0.0;
                            if (frac > 1.0) frac = 1.0;

                            int targetAlpha = (int)Math.Round(255.0 - frac * 125.0);
                            if (targetAlpha < a) buf[idx + 3] = (byte)targetAlpha;

                            // Pull bright halo pixels slightly toward adjacent interior color
                            if (innerCount > 0 && frac > 0.35) {
                                double blend = (frac - 0.35) / 0.65 * 0.55;
                                int nb = sumB / innerCount;
                                int ng = sumG / innerCount;
                                int nr = sumR / innerCount;
                                buf[idx]     = (byte)Math.Round(b + (nb - b) * blend);
                                buf[idx + 1] = (byte)Math.Round(g + (ng - g) * blend);
                                buf[idx + 2] = (byte)Math.Round(r + (nr - r) * blend);
                            }
                        }
                    }
                }

                // Compute opaque bounding box
                bool[] speckMask = null;
                if (ignoreSpecks) {
                    int sCount, keptCount;
                    speckMask = BuildSpeckMask(buf, w, h, stride, out sCount, out keptCount);
                    if (keptCount > 0) {
                        speckPixels = sCount;
                    } else {
                        speckMask = null;
                    }
                }

                for (int y = 0; y < h; y++) {
                    for (int x = 0; x < w; x++) {
                        int k = y * w + x;
                        if (speckMask != null && speckMask[k]) continue;
                        if (buf[y * stride + x * 4 + 3] > AlphaOpaqueThreshold) {
                            if (x < minX) minX = x;
                            if (y < minY) minY = y;
                            if (x > maxX) maxX = x;
                            if (y > maxY) maxY = y;
                        }
                    }
                }

                Marshal.Copy(buf, 0, data.Scan0, buf.Length);
            } finally {
                work.UnlockBits(data);
            }

            SpriteCutoutResult result = new SpriteCutoutResult();
            result.RemovedPixels = removed;
            result.IgnoredSpeckPixels = speckPixels;

            if (maxX < minX || maxY < minY) {
                if (!allowEmpty) {
                    throw new InvalidOperationException(
                        "Cutout result is completely empty (100% background/transparent). " +
                        "Check the input image or raise -Threshold (e.g., 248-252). Use -AllowEmpty to save a blank PNG.");
                }
                if (preserveDpi) work.SetResolution(srcDpiX, srcDpiY);
                work.Save(outTempPath, ImageFormat.Png);
                if (!string.IsNullOrEmpty(previewTempPath)) {
                    SavePreviewOnDark(work, previewTempPath);
                }
                result.Width = work.Width;
                result.Height = work.Height;
                result.Empty = true;
                return result;
            }

            int silW = maxX - minX + 1;
            int silH = maxY - minY + 1;
            int effPadTop = padTop >= 0 ? padTop : padSide;
            int effPadBottom = padBottomPct > 0.0
                ? (int)Math.Round(silH * (padBottomPct / 100.0))
                : padBottom;

            int paddedW = silW + padSide * 2;
            int paddedH = silH + effPadTop + effPadBottom;

            using (Bitmap padded = new Bitmap(paddedW, paddedH, PixelFormat.Format32bppArgb)) {
                padded.SetResolution(preserveDpi ? srcDpiX : 96f, preserveDpi ? srcDpiY : 96f);
                using (Graphics g = Graphics.FromImage(padded)) {
                    g.CompositingMode = CompositingMode.SourceCopy;
                    g.InterpolationMode = InterpolationMode.NearestNeighbor;
                    g.PixelOffsetMode = PixelOffsetMode.Half;
                    g.SmoothingMode = SmoothingMode.None;
                    g.Clear(Color.Transparent);
                    g.DrawImage(work,
                        new Rectangle(padSide, effPadTop, silW, silH),
                        minX, minY, silW, silH,
                        GraphicsUnit.Pixel);
                }

                Bitmap finalBmp = padded;
                Bitmap canvasBmp = null;
                try {
                    if (canvasW > 0 && canvasH > 0) {
                        canvasBmp = new Bitmap(canvasW, canvasH, PixelFormat.Format32bppArgb);
                        canvasBmp.SetResolution(preserveDpi ? srcDpiX : 96f, preserveDpi ? srcDpiY : 96f);
                        double scale = Math.Min(1.0, Math.Min((double)canvasW / paddedW, (double)canvasH / paddedH));
                        int drawW = Math.Max(1, (int)Math.Round(paddedW * scale));
                        int drawH = Math.Max(1, (int)Math.Round(paddedH * scale));
                        int destX = (canvasW - drawW) / 2;
                        int destY = canvasH - drawH;
                        using (Graphics cg = Graphics.FromImage(canvasBmp)) {
                            cg.Clear(Color.Transparent);
                            cg.CompositingMode = CompositingMode.SourceCopy;
                            cg.InterpolationMode = scale < 1.0 ? InterpolationMode.HighQualityBicubic : InterpolationMode.NearestNeighbor;
                            cg.PixelOffsetMode = scale < 1.0 ? PixelOffsetMode.HighQuality : PixelOffsetMode.Half;
                            cg.SmoothingMode = scale < 1.0 ? SmoothingMode.HighQuality : SmoothingMode.None;
                            cg.DrawImage(padded,
                                new Rectangle(destX, destY, drawW, drawH),
                                0, 0, paddedW, paddedH,
                                GraphicsUnit.Pixel);
                        }
                        finalBmp = canvasBmp;
                    }

                    finalBmp.Save(outTempPath, ImageFormat.Png);
                    if (!string.IsNullOrEmpty(previewTempPath)) {
                        SavePreviewOnDark(finalBmp, previewTempPath);
                    }
                    result.Width = finalBmp.Width;
                    result.Height = finalBmp.Height;
                    result.SilhouetteWidth = silW;
                    result.SilhouetteHeight = silH;
                    result.Empty = false;
                } finally {
                    if (canvasBmp != null) canvasBmp.Dispose();
                }
            }
            return result;
        } finally {
            if (work != null) work.Dispose();
        }
    }

    private static void EnqueueIfBg(
        int x, int y, int w, int h, int stride, byte[] buf, int threshold, bool[] visited, Queue<int> q
    ) {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        int k = y * w + x;
        if (visited[k]) return;
        int idx = y * stride + x * 4;
        int a = buf[idx + 3];
        if (a <= AlphaOpaqueThreshold || (buf[idx] >= threshold && buf[idx + 1] >= threshold && buf[idx + 2] >= threshold)) {
            visited[k] = true;
            q.Enqueue(k);
        }
    }
}
'@
    Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing
}

$tmpOut = $null
$tmpPreview = $null

try {
    $resolvedIn = Resolve-Path -LiteralPath $InputPath
    $inFull = $resolvedIn.ProviderPath
    if (-not (Test-Path -LiteralPath $inFull -PathType Leaf)) {
        throw "Input path is not a file: $inFull"
    }

    $extIn = [System.IO.Path]::GetExtension($inFull).ToLowerInvariant()
    if ($extIn -eq '.webp' -or (Test-IsWebPFile -FilePath $inFull)) {
        throw "WebP is not supported by System.Drawing (GDI+). Convert '$inFull' to PNG or JPG first."
    }

    $outFull = Resolve-FullOutputPath -RawPath $OutputPath
    $extOut = [System.IO.Path]::GetExtension($outFull).ToLowerInvariant()
    if ($extOut -and $extOut -ne '.png') {
        Write-Warning "Output is always encoded as PNG regardless of extension '$extOut'."
    }
    Ensure-ParentDirectory -FilePath $outFull

    $previewFull = $null
    if (-not [string]::IsNullOrWhiteSpace($PreviewDark)) {
        $previewFull = Resolve-FullOutputPath -RawPath $PreviewDark
        Ensure-ParentDirectory -FilePath $previewFull
    }

    $seedCoords = New-Object 'System.Collections.Generic.List[int]'
    if (-not [string]::IsNullOrWhiteSpace($ExtraSeeds)) {
        $parsed = Parse-SeedString -Text $ExtraSeeds
        if ($parsed.Count -gt 0) { $seedCoords.AddRange($parsed) }
    }
    if (-not [string]::IsNullOrWhiteSpace($SeedFile)) {
        $seedPath = (Resolve-Path -LiteralPath $SeedFile).ProviderPath
        $seedText = [System.IO.File]::ReadAllText($seedPath, [System.Text.Encoding]::UTF8)
        $parsedFile = Parse-SeedString -Text $seedText
        if ($parsedFile.Count -gt 0) { $seedCoords.AddRange($parsedFile) }
    }

    $nonce = [Guid]::NewGuid().ToString('N').Substring(0, 8)
    $tmpOut = "$outFull.$PID.$nonce.tmp"
    if ($previewFull) {
        $tmpPreview = "$previewFull.$PID.$nonce.tmp"
    }

    $res = [SpriteCutout]::Run(
        $inFull,
        $tmpOut,
        $Threshold,
        $PadBottom,
        $PadSide,
        $PadTop,
        $PadBottomPct,
        $CanvasW,
        $CanvasH,
        $seedCoords.ToArray(),
        (-not $NoDefringe.IsPresent),
        $IgnoreSpecks.IsPresent,
        $AllowEmpty.IsPresent,
        $PreserveDpi.IsPresent,
        $tmpPreview
    )

    Move-TempFileAtomic -TempPath $tmpOut -DestPath $outFull
    $tmpOut = $null

    if ($previewFull -and $tmpPreview) {
        Move-TempFileAtomic -TempPath $tmpPreview -DestPath $previewFull
        $tmpPreview = $null
    }

    if ($res.Empty) {
        Write-Output "CUTOUT OK (EMPTY) -> $outFull ($($res.Width)x$($res.Height))"
    } else {
        $extra = ''
        if ($res.IgnoredSpeckPixels -gt 0) { $extra = ", ignored_specks=$($res.IgnoredSpeckPixels)" }
        Write-Output "CUTOUT OK -> $outFull ($($res.Width)x$($res.Height), silhouette=$($res.SilhouetteWidth)x$($res.SilhouetteHeight), removed_px=$($res.RemovedPixels)$extra)"
    }
    if ($previewFull) {
        Write-Output "PREVIEW OK -> $previewFull"
    }
} catch {
    [Console]::Error.WriteLine("CUTOUT ERROR: $($_.Exception.Message)")
    exit 1
} finally {
    if ($tmpOut -and (Test-Path -LiteralPath $tmpOut)) {
        try { [System.IO.File]::Delete($tmpOut) } catch { }
    }
    if ($tmpPreview -and (Test-Path -LiteralPath $tmpPreview)) {
        try { [System.IO.File]::Delete($tmpPreview) } catch { }
    }
}
