import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AppSettings,
  Meal,
  PantryItem,
  PlanEntry,
} from '../types/models'
import type { Repositories } from './repositories'
import { exportBackup, importBackup } from './backup'

interface BackupState {
  meals: Meal[]
  pantry: PantryItem[]
  planEntries: PlanEntry[]
  settings: AppSettings
}

function createRepositories(initial: Partial<BackupState> = {}) {
  const state: BackupState = {
    meals: initial.meals ?? [],
    pantry: initial.pantry ?? [],
    planEntries: initial.planEntries ?? [],
    settings: initial.settings ?? {
      id: 'settings',
      weekStartsOn: 1,
      locale: 'en',
      lastActivePlan: 'adults',
    },
  }

  const repositories: Repositories = {
    meals: {
      list: async () => state.meals.filter((meal) => !meal.deleted),
      get: async (id) => state.meals.find((meal) => meal.id === id),
      upsert: async (meal) => {
        const duplicate = state.meals.find(
          (existing) =>
            !existing.deleted &&
            !meal.deleted &&
            existing.id !== meal.id &&
            existing.name.toLowerCase() === meal.name.toLowerCase(),
        )
        if (duplicate) {
          return duplicate
        }
        state.meals = [
          ...state.meals.filter((existing) => existing.id !== meal.id),
          meal,
        ]
        return meal
      },
      remove: async (id) => {
        state.meals = state.meals.map((meal) =>
          meal.id === id ? { ...meal, deleted: true } : meal,
        )
      },
      findByName: async (name) =>
        state.meals.find(
          (meal) =>
            !meal.deleted &&
            meal.name.toLowerCase() === name.toLowerCase(),
        ),
    },
    pantry: {
      list: async () => state.pantry.filter((item) => !item.deleted),
      upsert: async (item) => {
        const duplicate = state.pantry.find(
          (existing) =>
            !existing.deleted &&
            !item.deleted &&
            existing.id !== item.id &&
            existing.name.toLowerCase() === item.name.toLowerCase(),
        )
        if (duplicate) {
          return duplicate
        }
        state.pantry = [
          ...state.pantry.filter((existing) => existing.id !== item.id),
          item,
        ]
        return item
      },
      remove: async (id) => {
        state.pantry = state.pantry.map((item) =>
          item.id === id ? { ...item, deleted: true } : item,
        )
      },
    },
    plans: {
      listAll: async () =>
        state.planEntries.filter((entry) => !entry.deleted),
      getWeek: async (weekStart, plan) =>
        state.planEntries.filter(
          (entry) =>
            !entry.deleted &&
            entry.weekStart === weekStart &&
            entry.plan === plan,
        ),
      listCell: async (date, plan, slot) =>
        state.planEntries.filter(
          (entry) =>
            !entry.deleted &&
            entry.date === date &&
            entry.plan === plan &&
            entry.slot === slot,
        ),
      upsertEntry: async (entry) => {
        state.planEntries = [
          ...state.planEntries.filter((existing) => existing.id !== entry.id),
          entry,
        ]
      },
      saveCell: async () => ({ created: [], deletedIds: [] }),
      restoreEntries: async (ids) => {
        state.planEntries = state.planEntries.map((entry) =>
          ids.includes(entry.id) ? { ...entry, deleted: false } : entry,
        )
      },
      removeEntry: async (id) => {
        state.planEntries = state.planEntries.map((entry) =>
          entry.id === id ? { ...entry, deleted: true } : entry,
        )
      },
      clearWeek: async () => [],
      copyWeek: async () => undefined,
    },
    settings: {
      get: async () => state.settings,
      update: async (patch) => {
        state.settings = { ...state.settings, ...patch }
      },
    },
  }

  return { repositories, state }
}

const meal: Meal = {
  id: 'meal-1',
  name: 'Pasta',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  deleted: false,
  suitableFor: ['adults'],
  favorite: true,
  ingredientIds: ['pantry-1'],
  useCount: 2,
}

const pantryItem: PantryItem = {
  id: 'pantry-1',
  name: 'Tomatoes',
  category: 'Vegetables',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  deleted: false,
  status: 'low',
  needsToBuy: true,
  bought: false,
}

const planEntry: PlanEntry = {
  id: 'entry-1',
  weekStart: '2026-01-05',
  date: '2026-01-05',
  plan: 'adults',
  slot: 'dinner',
  mealId: 'meal-1',
  title: 'Pasta',
  details: 'With tomato sauce',
  order: 0,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  deleted: false,
}

const settings: AppSettings = {
  id: 'settings',
  weekStartsOn: 0,
  locale: 'en',
  lastActivePlan: 'daughter',
}

describe('backup import and export', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('exports and restores data through repositories, soft-deleting replaced records', async () => {
    const source = createRepositories({
      meals: [meal],
      pantry: [pantryItem],
      planEntries: [planEntry],
      settings,
    })
    const target = createRepositories({
      meals: [{ ...meal, id: 'local-only', name: 'Local meal' }],
    })

    const backup = await exportBackup(source.repositories)
    const restoredSettings = await importBackup(
      JSON.stringify(backup),
      'replace',
      target.repositories,
    )

    expect(await target.repositories.meals.list()).toEqual([meal])
    expect(await target.repositories.pantry.list()).toEqual([pantryItem])
    expect(await target.repositories.plans.listAll()).toEqual([planEntry])
    expect(target.state.meals).toContainEqual({
      ...meal,
      id: 'local-only',
      name: 'Local meal',
      deleted: true,
    })
    expect(target.state.settings).toEqual(settings)
    expect(restoredSettings).toEqual(settings)
  })

  it('remaps imported dish and ingredient references to matching household records', async () => {
    const existingPantry = { ...pantryItem, id: 'household-pantry' }
    const existingMeal = {
      ...meal,
      id: 'household-meal',
      ingredientIds: [existingPantry.id],
    }
    const target = createRepositories({
      pantry: [existingPantry],
      meals: [existingMeal],
    })
    const backupSource = createRepositories({
      pantry: [pantryItem],
      meals: [meal],
      planEntries: [planEntry],
    })

    const backup = await exportBackup(backupSource.repositories)
    await importBackup(JSON.stringify(backup), 'merge', target.repositories)

    expect(await target.repositories.meals.list()).toEqual([existingMeal])
    expect(await target.repositories.plans.listAll()).toEqual([
      { ...planEntry, mealId: existingMeal.id },
    ])
    expect(target.state.meals).toHaveLength(1)
    expect(target.state.pantry).toHaveLength(1)
  })

  it('defaults bought to false when importing a backup created before the field existed', async () => {
    const source = createRepositories({ pantry: [pantryItem] })
    const target = createRepositories()
    const backup = await exportBackup(source.repositories)
    const legacyContents = JSON.stringify({
      ...backup,
      data: {
        ...backup.data,
        pantry: [{ ...pantryItem, bought: undefined }],
      },
    })

    await importBackup(legacyContents, 'replace', target.repositories)

    expect(await target.repositories.pantry.list()).toMatchObject([
      { bought: false },
    ])
  })

  it('rejects invalid input without modifying existing data', async () => {
    const target = createRepositories({ meals: [meal] })

    await expect(
      importBackup('{not json', 'replace', target.repositories),
    ).rejects.toThrow('not valid JSON')
    expect(await target.repositories.meals.list()).toEqual([meal])
  })
})
