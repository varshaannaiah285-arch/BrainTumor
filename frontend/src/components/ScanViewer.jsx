import { useEffect, useState } from 'react'
import { Eye, Layers, Loader2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'
import { fetchProtectedBlobUrl } from '../api'

export function ProtectedScanImage({ scanId, kind, alt = 'MRI scan', className = '' }) {
  const [src, setSrc] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    let objectUrl = null
    setSrc(null)
    setError(false)

    fetchProtectedBlobUrl(`/api/scans/${scanId}/asset/${kind}`)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url)
          return
        }
        objectUrl = url
        setSrc(url)
      })
      .catch(() => {
        if (active) setError(true)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [scanId, kind])

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-slate-900 text-slate-500 text-xs ${className}`}>
        Asset unavailable
      </div>
    )
  }
  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-slate-900 text-slate-400 ${className}`}>
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    )
  }
  return <img src={src} alt={alt} className={className} />
}

export default function ScanViewer({ scan }) {
  const [mode, setMode] = useState('overlay') // overlay | contour | mask | gradcam
  const [opacity, setOpacity] = useState(85)
  const [zoom, setZoom] = useState(1)
  const [sliceIdx, setSliceIdx] = useState(scan?.analyzed_slice_index ?? 0)
  const [scrubbed, setScrubbed] = useState(false)

  const [origUrl, setOrigUrl] = useState(null)
  const [layerUrl, setLayerUrl] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setSliceIdx(scan?.analyzed_slice_index ?? 0)
    setScrubbed(false)
  }, [scan?.id, scan?.analyzed_slice_index])

  useEffect(() => {
    if (!scan) return
    let active = true
    const urls = []
    setLoading(true)

    const load = async () => {
      try {
        if (scrubbed && scan.file_format === 'nifti' && scan.slice_count > 1) {
          const o = await fetchProtectedBlobUrl(
            `/api/scans/${scan.id}/slice/${sliceIdx}?overlay=false`
          )
          const l = await fetchProtectedBlobUrl(
            `/api/scans/${scan.id}/slice/${sliceIdx}?overlay=true`
          )
          urls.push(o, l)
          if (active) {
            setOrigUrl(o)
            setLayerUrl(l)
          }
          return
        }
        const o = await fetchProtectedBlobUrl(`/api/scans/${scan.id}/asset/original`)
        urls.push(o)
        const targetKind =
          mode === 'gradcam' && scan.has_gradcam
            ? 'gradcam'
            : mode === 'mask'
            ? 'mask'
            : mode === 'contour'
            ? 'contour'
            : 'overlay'
        const l = await fetchProtectedBlobUrl(`/api/scans/${scan.id}/asset/${targetKind}`)
        urls.push(l)
        if (active) {
          setOrigUrl(o)
          setLayerUrl(l)
        }
      } catch {
        // leave null
      } finally {
        if (active) setLoading(false)
      }
    }
    load()

    return () => {
      active = false
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [scan, mode, sliceIdx, scrubbed])

  const modes = [
    { key: 'overlay', label: 'Colour Overlay', enabled: scan?.has_overlay },
    { key: 'contour', label: 'Boundary Contours', enabled: scan?.has_contour },
    { key: 'mask', label: 'Segmentation Mask', enabled: scan?.has_mask },
    { key: 'gradcam', label: 'Grad-CAM', enabled: scan?.has_gradcam },
  ]

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden print-card">
      {/* Toolbar */}
      <div className="no-print px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {modes.map((m) => (
            <button
              key={m.key}
              disabled={!m.enabled}
              onClick={() => setMode(m.key)}
              title={!m.enabled && m.key === 'gradcam' ? 'Requires trained ResNet18 checkpoint' : ''}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                mode === m.key
                  ? 'bg-indigo-600 text-white'
                  : m.enabled
                  ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer'
                  : 'bg-slate-800/40 text-slate-600 cursor-not-allowed'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Layers className="w-3.5 h-3.5" />
            <span>Opacity</span>
            <input
              type="range"
              min="0"
              max="100"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="w-20 accent-indigo-500"
            />
            <span className="w-8 text-right font-mono">{opacity}%</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono text-slate-400 w-10 text-center">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(1)
                setOpacity(85)
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Reset view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Side-by-side MRI images */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Eye className="w-3.5 h-3.5 text-slate-400" /> Original MRI Slice
              {scan.slice_count > 1 && ` (#${scan.analyzed_slice_index + 1}/${scan.slice_count})`}
            </span>
            <span className="uppercase font-mono text-[11px]">{scan.file_format}</span>
          </div>
          <div className="aspect-square rounded-xl bg-black border border-slate-800 overflow-hidden flex items-center justify-center">
            {loading || !origUrl ? (
              <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
            ) : (
              <img
                src={origUrl}
                alt="Original MRI"
                style={{ transform: `scale(${zoom})` }}
                className="w-full h-full object-contain transition-transform duration-150"
              />
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-indigo-300">
              {mode === 'overlay' && 'Segmented Candidate Overlay'}
              {mode === 'contour' && 'Boundary Contours & Crosshairs'}
              {mode === 'mask' && 'Color-Coded Segmentation Mask'}
              {mode === 'gradcam' && 'ResNet18 Grad-CAM Attention Map'}
            </span>
            <span>{scan.candidate_region_count} region(s)</span>
          </div>
          <div className="relative aspect-square rounded-xl bg-black border border-slate-800 overflow-hidden flex items-center justify-center">
            {loading || !origUrl || !layerUrl ? (
              <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
            ) : (
              <>
                <img
                  src={origUrl}
                  alt="Base MRI"
                  style={{ transform: `scale(${zoom})` }}
                  className="absolute inset-0 w-full h-full object-contain transition-transform duration-150"
                />
                <img
                  src={layerUrl}
                  alt="Segmented overlay"
                  style={{ transform: `scale(${zoom})`, opacity: opacity / 100 }}
                  className="absolute inset-0 w-full h-full object-contain transition-transform duration-150"
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3D NIfTI Slice Navigator */}
      {scan?.file_format === 'nifti' && scan.slice_count > 1 && (
        <div className="no-print px-4 pb-3 flex items-center gap-3 text-xs text-cyan-200 border-t border-slate-800/80 pt-3">
          <span className="font-mono whitespace-nowrap">
            Slice {sliceIdx + 1} / {scan.slice_count}
          </span>
          <input
            type="range"
            min="0"
            max={scan.slice_count - 1}
            value={sliceIdx}
            onChange={(e) => {
              setSliceIdx(Number(e.target.value))
              setScrubbed(true)
            }}
            className="flex-1 accent-cyan-400"
          />
        </div>
      )}

      {/* Legend */}
      {scan.regions_json && scan.regions_json.length > 0 && (
        <div className="px-4 pb-4 flex flex-wrap items-center gap-3 text-xs">
          {scan.regions_json.map((r) => (
            <div
              key={r.region_id}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: r.color_hex }}
              />
              <span className="font-semibold text-slate-200">{r.region_id}</span>
              <span className="text-slate-400">{r.location_quadrant}</span>
              <span className="text-slate-500 font-mono">{r.area_px} px</span>
              {r.area_mm2 != null && (
                <span className="text-cyan-300 font-mono">{r.area_mm2} mm²</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
