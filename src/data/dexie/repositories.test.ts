import 'fake-indexeddb/auto'
import { addDays, format, parseISO } from 'date-fns'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Meal, PantryItem, PlanEntry } from '../../types/models'
import { MealPlannerDatabase } from './db'
import { DexieMealRepository } from './mealRepo'
import { DexiePantryRepository } from './pantryRepo'
import { DexiePlanRepository } from './planRepo'
import { DexieSettingsRepository } from './settingsRepo'

let database: MealPlannerDatabase

beforeEach(async () => {
  database = new MealPlannerDatabase(
    `family-meal-planner-test-${globalThis.crypto.randomUUID()}`,
  )
  await database.open()
})

afterEach(async () => {
  await database.delete()
})

function makeMeal(overrides: Partial<Meal> = {}): Meal {
  return {
    id: 'meal-1',
    name: 'Pasta',
    createdAt: 'stale-created-at',
    updatedAt: 'stale-updated-at',
    deleted: true,
    suitableFor: ['adults', 'daughter'],
    favorite: false,
    ingredientIds: [],
    useCount: 0,
    ...overrides,
  }
}

function makePantryItem(overrides: Partial<PantryItem> = {}): PantryItem {
  return {
    id: 'pantry-1',
    name: 'Milk',
    category: 'Dairy',
    createdAt: 'stale-created-at',
    updatedAt: 'stale-updated-at',
    deleted: true,
    status: 'in_stock',
    needsToBuy: false,
    ...overrides,
  }
}

function makePlanEntry(overrides: Partial<PlanEntry> = {}): PlanEntry {
  return {
    id: 'entry-1',
    weekStart: '2026-03-02',
    date: '2026-03-02',
    plan: 'adults',
    slot: 'breakfast',
    title: 'Porridge',
    createdAt: 'stale-created-at',
    updatedAt: 'stale-updated-at',
    deleted: true,
    ...overrides,
  }
}

describe('DexieMealRepository', () => {
  it('creates, updates metadata, soft deletes, and excludes deleted meals', async () => {
    const repository = new DexieMealRepository(database)
    await repository.upsert(makeMeal())

    const created = await repository.get('meal-1')
    expect(created).toMatchObject({ deleted: false, name: 'Pasta' })
    expect(created?.createdAt).not.toBe('stale-created-at')
    expect(created?.updatedAt).not.toBe('stale-updated-at')
    if (!created) {
      throw new Error('Expected the meal to be stored.')
    }

    await repository.upsert(
      makeMeal({
        ...created,
        name: 'Tomato Pasta',
        createdAt: 'caller-created-at',
        updatedAt: 'caller-updated-at',
        deleted: true,
      }),
    )
    const updated = await repository.get('meal-1')
    expect(updated?.name).toBe('Tomato Pasta')
    expect(updated?.createdAt).toBe(created?.createdAt)
    expect(updated?.updatedAt).not.toBe('caller-updated-at')
    expect(updated?.deleted).toBe(false)

    await repository.remove('meal-1')
    expect(await repository.get('meal-1')).toBeUndefined()
    expect(await repository.list()).toEqual([])
    expect((await database.meals.get('meal-1'))?.deleted).toBe(true)

    await repository.upsert(
      makeMeal({ id: 'meal-1', name: 'Pasta restored', deleted: false }),
    )
    expect(await repository.get('meal-1')).toMatchObject({
      name: 'Pasta restored',
      deleted: false,
    })
  })

  it('finds active meals by name without case sensitivity', async () => {
    const repository = new DexieMealRepository(database)
    await repository.upsert(makeMeal({ name: 'Spaghetti' }))

    expect(await repository.findByName('sPaGhEtTi')).toMatchObject({
      id: 'meal-1',
      name: 'Spaghetti',
    })
  })
})

describe('DexiePantryRepository', () => {
  it('creates, updates metadata, soft deletes, and excludes deleted items', async () => {
    const repository = new DexiePantryRepository(database)
    await repository.upsert(makePantryItem())

    const created = await database.pantry.get('pantry-1')
    expect(created).toMatchObject({ deleted: false, name: 'Milk' })
    expect(created?.createdAt).not.toBe('stale-created-at')
    expect(created?.updatedAt).not.toBe('stale-updated-at')
    if (!created) {
      throw new Error('Expected the pantry item to be stored.')
    }

    await repository.upsert(
      makePantryItem({
        ...created,
        status: 'low',
        createdAt: 'caller-created-at',
        updatedAt: 'caller-updated-at',
      }),
    )
    const updated = await database.pantry.get('pantry-1')
    expect(updated?.status).toBe('low')
    expect(updated?.createdAt).toBe(created?.createdAt)
    expect(updated?.updatedAt).not.toBe('caller-updated-at')

    await repository.remove('pantry-1')
    expect(await repository.list()).toEqual([])
    expect((await database.pantry.get('pantry-1'))?.deleted).toBe(true)
  })
})

describe('DexiePlanRepository', () => {
  it('creates, updates, soft deletes, and excludes deleted entries', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(makePlanEntry())

    const created = await database.planEntries.get('entry-1')
    expect(created).toMatchObject({ deleted: false, title: 'Porridge' })
    expect(created?.createdAt).not.toBe('stale-created-at')
    expect(created?.updatedAt).not.toBe('stale-updated-at')
    if (!created) {
      throw new Error('Expected the plan entry to be stored.')
    }

    await repository.upsertEntry(
      makePlanEntry({
        ...created,
        title: 'Toast',
        createdAt: 'caller-created-at',
        updatedAt: 'caller-updated-at',
      }),
    )
    const updated = await database.planEntries.get('entry-1')
    expect(updated?.title).toBe('Toast')
    expect(updated?.createdAt).toBe(created?.createdAt)
    expect(updated?.updatedAt).not.toBe('caller-updated-at')

    await repository.removeEntry('entry-1')
    expect(await repository.getWeek('2026-03-02', 'adults')).toEqual([])
    expect((await database.planEntries.get('entry-1'))?.deleted).toBe(true)
  })

  it('keeps only one active entry for a date, plan, and slot', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(makePlanEntry({ id: 'first', title: 'Porridge' }))
    await repository.upsertEntry(makePlanEntry({ id: 'second', title: 'Toast' }))

    expect(await repository.getWeek('2026-03-02', 'adults')).toMatchObject([
      { id: 'second', title: 'Toast' },
    ])
    expect((await database.planEntries.get('first'))?.deleted).toBe(true)
  })

  it('tracks meal usage on new and changed links but not unchanged updates', async () => {
    const mealRepository = new DexieMealRepository(database)
    const planRepository = new DexiePlanRepository(database)
    await mealRepository.upsert(makeMeal({ id: 'meal-1', name: 'Pasta' }))
    await mealRepository.upsert(makeMeal({ id: 'meal-2', name: 'Soup' }))

    const entry = makePlanEntry({ mealId: 'meal-1' })
    await planRepository.upsertEntry(entry)
    expect(await mealRepository.get('meal-1')).toMatchObject({
      lastUsedAt: entry.date,
      useCount: 1,
    })

    await planRepository.upsertEntry({ ...entry, date: '2026-03-03' })
    expect(await mealRepository.get('meal-1')).toMatchObject({
      lastUsedAt: '2026-03-03',
      useCount: 1,
    })

    await planRepository.upsertEntry({
      ...entry,
      date: '2026-03-04',
      mealId: 'meal-2',
    })
    expect(await mealRepository.get('meal-2')).toMatchObject({
      lastUsedAt: '2026-03-04',
      useCount: 1,
    })
    expect(await mealRepository.get('meal-1')).toMatchObject({ useCount: 1 })

    await planRepository.removeEntry(entry.id)
    await planRepository.upsertEntry({
      ...entry,
      date: '2026-03-04',
      mealId: 'meal-2',
      deleted: false,
    })
    expect(await planRepository.getWeek('2026-03-02', 'adults')).toHaveLength(1)
    expect(await mealRepository.get('meal-2')).toMatchObject({ useCount: 1 })
  })

  it('soft deletes all active entries in a week and returns them for undo', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(makePlanEntry({ id: 'breakfast' }))
    await repository.upsertEntry(
      makePlanEntry({
        id: 'dinner',
        date: '2026-03-03',
        slot: 'dinner',
      }),
    )
    await repository.upsertEntry(
      makePlanEntry({ id: 'daughter-entry', plan: 'daughter' }),
    )

    const cleared = await repository.clearWeek('2026-03-02', 'adults')

    expect(cleared.map((entry) => entry.id).sort()).toEqual([
      'breakfast',
      'dinner',
    ])
    expect(await repository.getWeek('2026-03-02', 'adults')).toEqual([])
    expect(await repository.getWeek('2026-03-02', 'daughter')).toHaveLength(1)
    expect((await database.planEntries.get('breakfast'))?.deleted).toBe(true)
    expect((await database.planEntries.get('dinner'))?.deleted).toBe(true)
  })

  it('copies only into empty cells in fill_empty mode', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(
      makePlanEntry({ id: 'source-breakfast', title: 'Porridge' }),
    )
    await repository.upsertEntry(
      makePlanEntry({
        id: 'source-dinner',
        date: '2026-03-03',
        slot: 'dinner',
        title: 'Soup',
      }),
    )
    await repository.upsertEntry(
      makePlanEntry({
        id: 'existing-target',
        weekStart: '2026-03-09',
        date: '2026-03-09',
        title: 'Pancakes',
      }),
    )

    await repository.copyWeek(
      '2026-03-02',
      '2026-03-09',
      'adults',
      'fill_empty',
    )

    const copiedWeek = await repository.getWeek('2026-03-09', 'adults')
    expect(copiedWeek).toHaveLength(2)
    expect(copiedWeek).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'existing-target',
          date: '2026-03-09',
          title: 'Pancakes',
        }),
        expect.objectContaining({
          weekStart: '2026-03-09',
          date: '2026-03-10',
          title: 'Soup',
          deleted: false,
        }),
      ]),
    )
    expect(
      copiedWeek.find((entry) => entry.title === 'Soup')?.date,
    ).toBe(format(addDays(parseISO('2026-03-03'), 7), 'yyyy-MM-dd'))
  })

  it('soft deletes old target entries and copies the source in replace mode', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(
      makePlanEntry({ id: 'source', title: 'Porridge' }),
    )
    await repository.upsertEntry(
      makePlanEntry({
        id: 'old-target',
        weekStart: '2026-03-09',
        date: '2026-03-09',
        title: 'Old meal',
      }),
    )

    await repository.copyWeek(
      '2026-03-02',
      '2026-03-09',
      'adults',
      'replace',
    )

    expect((await database.planEntries.get('old-target'))?.deleted).toBe(true)
    expect(await repository.getWeek('2026-03-09', 'adults')).toMatchObject([
      {
        weekStart: '2026-03-09',
        date: '2026-03-09',
        title: 'Porridge',
        deleted: false,
      },
    ])
    expect(
      (await repository.getWeek('2026-03-09', 'adults')).find(
        (entry) => entry.title === 'Porridge',
      )?.date,
    ).toBe(format(addDays(parseISO('2026-03-02'), 7), 'yyyy-MM-dd'))
  })
})

describe('DexieSettingsRepository', () => {
  it('returns defaults and updates the settings record', async () => {
    const repository = new DexieSettingsRepository(database)

    expect(await repository.get()).toEqual({
      id: 'settings',
      weekStartsOn: 1,
      locale: 'en',
      lastActivePlan: 'adults',
    })

    await repository.update({ weekStartsOn: 0, lastActivePlan: 'daughter' })

    expect(await repository.get()).toEqual({
      id: 'settings',
      weekStartsOn: 0,
      locale: 'en',
      lastActivePlan: 'daughter',
    })
  })
})
