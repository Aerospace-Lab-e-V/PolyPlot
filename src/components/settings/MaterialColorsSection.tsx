import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Button } from '../ui/button'
import type { DataframeConfig } from '../../config/defaultPlotConfig'
import { CUSTOM_SELECT_VALUE } from '../../config/uiOptions'
import { useI18n } from '../../uiTranslations'
import { applyColorProfileToDataframe, parseColorProfile, populateMaterialColorsForDataframe, profileTargetKeys } from '../../utils/configEditing'
import { COLOR_PROFILES } from '../../config/colorProfiles'
import { downloadBlob } from '../../utils/configIo'
import { useAttributionUnlocked } from '../../utils/attributionKey'
import { DEFAULT_DATAFRAME } from '../../config/settingsSections'
import { ExportIcon, Field, LanguageFields, Toggle, SettingsGroup } from '../common/AppControls'
import { ColorDot } from '../common/ColorPicker'

type Props = {
  activeDataframe: DataframeConfig
  customMaterialNames: Record<string, string>
  setCustomMaterialNames: Dispatch<SetStateAction<Record<string, string>>>
  includedLayerKeywords: string[]
  materialKeywordOptions: string[]
  patchActiveDataframe: (updater: (dataframe: DataframeConfig) => DataframeConfig) => void
  requestGenerateColors: (keys: string[]) => void
}

/** Renames a material color entry and keeps the order of the entries. */
const ImportIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
    <path d="M10 13V3M6 7l4-4 4 4M4 16h12" />
  </svg>
)
const renameMaterial = (df: DataframeConfig, material: string, nextName: string): DataframeConfig => {
  const nextKey = nextName.trim()
  if (!nextKey || nextKey === material || df.materialColors[nextKey] !== undefined) return df
  const nextColors = Object.fromEntries(Object.entries(df.materialColors).map(([key, value]) => [key === material ? nextKey : key, value]))
  return { ...df, materialColors: nextColors }
}

/** Legend title and position and the material colors; shared by all frames of the dataframe. */
export function MaterialColorsSection({
  activeDataframe,
  customMaterialNames,
  setCustomMaterialNames,
  includedLayerKeywords,
  materialKeywordOptions,
  patchActiveDataframe,
  requestGenerateColors,
}: Props) {
  const { t } = useI18n()
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const attributionUnlocked = useAttributionUnlocked()
  const profileFileRef = useRef<HTMLInputElement>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  // a profile with fewer colors than targeted entries waits here until the user chose what to do
  const [overflow, setOverflow] = useState<{ name: string; colors: string[]; entries: number } | null>(null)
  // shift+click on an entry selects it; a click anywhere else clears the selection
  const [selected, setSelected] = useState<string[]>([])
  useEffect(() => {
    if (selected.length === 0) return
    const clear = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (event.shiftKey && target?.closest('[data-material-chip]')) return
      // the generate button keeps the selection: it is what gets regenerated
      if (target?.closest('[data-keep-material-selection]')) return
      setSelected([])
    }
    document.addEventListener('pointerdown', clear)
    return () => document.removeEventListener('pointerdown', clear)
  }, [selected.length])
  useEffect(() => {
    if (!confirmDeleteAll) return
    const timer = window.setTimeout(() => setConfirmDeleteAll(false), 3000)
    return () => window.clearTimeout(timer)
  }, [confirmDeleteAll])
  // "default" (points without a material color) is kept
  const deletableCount = Object.keys(activeDataframe.materialColors).filter((material) => material !== 'default').length
  const applyProfile = (name: string, colors: string[], selectedKeys: string[]) => {
    setProfileError(null)
    const entries = profileTargetKeys(activeDataframe, selectedKeys).length
    if (colors.length === 0 || entries === 0) return
    if (entries > colors.length) {
      setOverflow({ name, colors, entries })
      return
    }
    patchActiveDataframe((df) => applyColorProfileToDataframe(df, colors, selectedKeys, false))
  }
  const importProfile = async (file: File) => {
    const colors = parseColorProfile(await file.text())
    if (colors.length === 0) {
      setProfileError(t('colorProfileImportEmpty'))
      return
    }
    applyProfile(file.name, colors, selected)
  }
  // the entries (the selection, if any) as a profile file that can be imported again
  const exportProfile = () => {
    const colors = profileTargetKeys(activeDataframe, selected).map((key) => activeDataframe.materialColors[key])
    downloadBlob(new Blob([JSON.stringify(colors, null, 2)], { type: 'application/json' }), 'color-profile.json')
  }
  const setColor = (material: string, color: string) =>
    patchActiveDataframe((df) => ({ ...df, materialColors: { ...df.materialColors, [material]: color } }))

  return (
    <>
      <div className="grid gap-4 @lg:grid-cols-2">
        <LanguageFields
          label={t('legendTitle')}
          jsonPath="dataframes[i].legend_title"
          level="check"
          languages={activeDataframe.plotLanguages}
          selectedLanguage={activeDataframe.language}
          value={(lang) => activeDataframe.legendTitle[lang] ?? ''}
          onChange={(lang, next) => patchActiveDataframe((df) => ({ ...df, legendTitle: { ...df.legendTitle, [lang]: next } }))}
        />
        <Field label={t('legendPosition')} jsonPath="dataframes[i].legend_above" level="default" changed={activeDataframe.legendAbove !== DEFAULT_DATAFRAME.legendAbove} onReset={() => patchActiveDataframe((df) => ({ ...df, legendAbove: DEFAULT_DATAFRAME.legendAbove }))}>
          <Toggle<'right' | 'above' | 'none'>
            ariaLabel={t('legendPosition')}
            value={activeDataframe.legendAbove === null ? 'none' : activeDataframe.legendAbove ? 'above' : 'right'}
            onChange={(next) => patchActiveDataframe((df) => ({ ...df, legendAbove: next === 'none' ? null : next === 'above' }))}
            options={[{ value: 'right', label: t('legendRight') }, { value: 'above', label: t('legendAbove') }, { value: 'none', label: t('legendNone') }]}
          />
        </Field>
      </div>

      <SettingsGroup
        actions={(
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                patchActiveDataframe((df) => {
                  let key = ''
                  while (df.materialColors[key] !== undefined) key += ' '
                  return { ...df, materialColors: { ...df.materialColors, [key]: '#000000' } }
                })
              }
            >
              + {t('color')}
            </Button>
            <div data-level="default" className="flex items-center gap-2">
            <select
              data-keep-material-selection
              className="h-8 cursor-pointer rounded-md border border-zinc-300 bg-transparent px-2 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-950"
              aria-label={t('colorProfile')}
              title={t('colorProfileHint')}
              value=""
              onChange={(event) => {
                const profile = COLOR_PROFILES.find((entry) => entry.id === event.target.value)
                if (profile) applyProfile(profile.name, profile.colors, selected)
              }}
            >
              <option value="" disabled>{t('colorProfile')}</option>
              {COLOR_PROFILES.filter((profile) => !profile.requiresKey || attributionUnlocked).map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
            <Button type="button" variant="outline" size="sm" className="w-8 px-0" data-keep-material-selection title={t('colorProfileImport')} aria-label={t('colorProfileImport')} onClick={() => profileFileRef.current?.click()}>
              <ImportIcon />
            </Button>
            <Button type="button" variant="outline" size="sm" className="w-8 px-0" data-keep-material-selection title={t('colorProfileExport')} aria-label={t('colorProfileExport')} disabled={deletableCount === 0} onClick={exportProfile}>
              <ExportIcon />
            </Button>
            <input
              ref={profileFileRef}
              type="file"
              accept=".json,.txt,.csv,.gpl,text/*,application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void importProfile(file)
              }}
            />
            </div>
            <Button type="button" variant="outline" size="sm" title={t('populateColorsHint')} onClick={() => patchActiveDataframe((df) => populateMaterialColorsForDataframe(df, includedLayerKeywords))}>
              {t('populateColors')}
            </Button>
            <Button type="button" variant="outline" size="sm" data-keep-material-selection onClick={() => requestGenerateColors(selected.filter((key) => activeDataframe.materialColors[key] !== undefined && key !== 'default'))}>
              {selected.length > 0 ? `${t('generateColors')} (${selected.length})` : t('generateColors')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deletableCount === 0}
              className={confirmDeleteAll ? 'border-red-500 bg-red-600 text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-600 dark:text-white' : 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'}
              title={t('deleteAllColorsHint')}
              onClick={() => {
                if (!confirmDeleteAll) {
                  setConfirmDeleteAll(true)
                  return
                }
                setConfirmDeleteAll(false)
                patchActiveDataframe((df) => ({ ...df, materialColors: Object.fromEntries(Object.entries(df.materialColors).filter(([key]) => key === 'default')) }))
              }}
            >
              {confirmDeleteAll ? t('deleteAllColorsConfirm', { count: deletableCount }) : t('deleteAllColors')}
            </Button>
          </>
        )}
      >
        {overflow ? (
          <div data-keep-material-selection className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-brand-400 bg-brand-50 px-3 py-2 text-sm dark:bg-brand-950/40">
            <span>{t('colorProfileOverflow', { name: overflow.name, colors: overflow.colors.length, entries: overflow.entries })}</span>
            <Button type="button" size="sm" onClick={() => { patchActiveDataframe((df) => applyColorProfileToDataframe(df, overflow.colors, selected, true)); setOverflow(null) }}>{t('colorProfileCycle')}</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => { patchActiveDataframe((df) => applyColorProfileToDataframe(df, overflow.colors, selected, false)); setOverflow(null) }}>{t('colorProfileFirstOnly', { colors: overflow.colors.length })}</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setOverflow(null)}>{t('cancel')}</Button>
          </div>
        ) : null}
        {profileError ? <p role="alert" className="mb-2 text-xs text-red-600 dark:text-red-400">{profileError}</p> : null}
        <Field label={t('materialColors')} jsonPath="material_colors" level="check">
          <div className="flex flex-wrap gap-2">
            {Object.entries(activeDataframe.materialColors).map(([material, color]) => {
              const isDefault = material === 'default'
              const customDraft = customMaterialNames[material]
              return (
                <div
                  key={material}
                  data-material-chip
                  onClickCapture={(event) => {
                    if (!event.shiftKey || isDefault) return
                    // shift+click toggles the selection instead of acting on the control that was hit
                    event.preventDefault()
                    event.stopPropagation()
                    setSelected((current) => (current.includes(material) ? current.filter((key) => key !== material) : [...current, material]))
                  }}
                  className={`group flex h-9 min-w-0 items-center gap-1.5 rounded-full border bg-white pl-1.5 pr-1 dark:bg-zinc-950 ${selected.includes(material) ? 'border-brand-400 ring-2 ring-brand-400/60' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'}`}
                >
                  <ColorDot value={color} onChange={(next) => setColor(material, next)} label={`${t('color')} · ${material}`} size="sm" presets={Object.values(activeDataframe.materialColors)} />
                  {isDefault ? (
                    <span className="truncate px-1 text-sm font-medium">{material}</span>
                  ) : customDraft !== undefined ? (
                    <input
                      autoFocus
                      className="h-7 w-36 rounded-full border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                      value={customDraft}
                      placeholder={t('customMaterialName')}
                      onChange={(event) => setCustomMaterialNames((current) => ({ ...current, [material]: event.target.value }))}
                      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
                      onBlur={() => {
                        patchActiveDataframe((df) => renameMaterial(df, material, customMaterialNames[material] ?? ''))
                        setCustomMaterialNames((current) => {
                          const next = { ...current }
                          delete next[material]
                          return next
                        })
                      }}
                    />
                  ) : (
                    <select
                      className="h-7 max-w-44 cursor-pointer appearance-none truncate rounded-md border-0 bg-transparent px-1 text-sm font-medium [field-sizing:content] hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-400 dark:bg-zinc-950 dark:hover:bg-zinc-800"
                      value={material}
                      aria-label={t('customMaterialName')}
                      onChange={(event) => {
                        const nextValue = event.target.value
                        if (nextValue === CUSTOM_SELECT_VALUE) {
                          setCustomMaterialNames((current) => ({ ...current, [material]: material }))
                          return
                        }
                        patchActiveDataframe((df) => renameMaterial(df, material, nextValue))
                      }}
                    >
                      <option value={material}>{material.trim() || '…'}</option>
                      {/* a keyword has one color: the ones with an entry are left out */}
                      {materialKeywordOptions.filter((keyword) => activeDataframe.materialColors[keyword] === undefined).map((keyword) => <option key={keyword} value={keyword}>{keyword}</option>)}
                      <option value={CUSTOM_SELECT_VALUE}>{t('custom')}</option>
                    </select>
                  )}
                  <input
                    className="h-7 w-[4.75rem] shrink-0 rounded-md border-0 bg-transparent px-1 font-mono text-xs text-zinc-500 hover:bg-zinc-100 focus-visible:bg-white focus-visible:text-zinc-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-400 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:focus-visible:bg-zinc-900 dark:focus-visible:text-zinc-100"
                    value={color}
                    aria-label={`${t('color')} ${material}`}
                    onChange={(event) => setColor(material, event.target.value)}
                  />
                  {!isDefault ? (
                    <button
                      type="button"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-zinc-600 dark:text-zinc-400 hover:bg-red-500 hover:text-white"
                      onClick={() => patchActiveDataframe((df) => ({ ...df, materialColors: Object.fromEntries(Object.entries(df.materialColors).filter(([key]) => key !== material)) }))}
                      aria-label={t('removeNamed', { name: material })}
                      title={t('removeNamed', { name: material })}
                    >
                      ✕
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>
        </Field>
      </SettingsGroup>
    </>
  )
}
