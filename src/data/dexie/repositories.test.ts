import 'fake-indexeddb/auto'
import { addDays, format, parseISO } from 'date-fns'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Meal, PantryItem, PlanEntry } from '../../types/models'
import { copyCellToPlan } from '../copyCell'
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
    order: 0,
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

  it('keeps several entries active in one cell and updates only by id', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(
      makePlanEntry({ id: 'first', title: 'Porridge', order: 0 }),
    )
    await repository.upsertEntry(
      makePlanEntry({ id: 'second', title: 'Toast', order: 1 }),
    )
    await repository.upsertEntry(
      makePlanEntry({
        id: 'first',
        date: '2026-03-03',
        title: 'Updated porridge',
        order: 0,
      }),
    )

    expect(await repository.listCell('2026-03-02', 'adults', 'breakfast')).toEqual([
      expect.objectContaining({ id: 'second', title: 'Toast', deleted: false }),
    ])
    expect(await repository.listCell('2026-03-03', 'adults', 'breakfast')).toEqual([
      expect.objectContaining({
        id: 'first',
        title: 'Updated porridge',
        deleted: false,
      }),
    ])
  })

  it('creates, updates, removes and reorders entries when saving a cell', async () => {
    const repository = new DexiePlanRepository(database)
    const initial = await repository.saveCell(
      '2026-03-02',
      'adults',
      'breakfast',
      [
        { title: 'Porridge', details: 'With fruit' },
        { title: 'Toast' },
      ],
    )
    expect(initial.created).toHaveLength(2)
    expect(initial.created.map(({ order }) => order)).toEqual([0, 1])
    const [porridge, toast] = initial.created
    if (!porridge || !toast) {
      throw new Error('Expected both dishes to be created.')
    }

    const updated = await repository.saveCell(
      '2026-03-02',
      'adults',
      'breakfast',
      [
        { id: toast.id, title: 'Toast', details: 'Sourdough' },
        { title: 'Yogurt' },
      ],
    )
    expect(updated.created).toHaveLength(1)
    expect(updated.deletedIds).toEqual([porridge.id])
    expect(await repository.listCell('2026-03-02', 'adults', 'breakfast')).toEqual([
      expect.objectContaining({
        id: toast.id,
        title: 'Toast',
        details: 'Sourdough',
        order: 0,
      }),
      expect.objectContaining({ title: 'Yogurt', order: 1 }),
    ])
    expect((await database.planEntries.get(porridge.id))?.deleted).toBe(true)
  })

  it('rolls back a cell save when any draft is invalid', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.saveCell('2026-03-02', 'adults', 'breakfast', [
      { title: 'Porridge' },
    ])

    await expect(
      repository.saveCell('2026-03-02', 'adults', 'breakfast', [
        { title: 'Temporary new dish' },
        { id: 'not-in-this-cell', title: 'Invalid dish' },
      ]),
    ).rejects.toThrow('does not belong to this active cell')

    expect(await repository.listCell('2026-03-02', 'adults', 'breakfast')).toEqual([
      expect.objectContaining({ title: 'Porridge', order: 0 }),
    ])
    expect(await database.planEntries.toArray()).toHaveLength(1)
  })

  it('restores every soft-deleted entry by id', async () => {
    const repository = new DexiePlanRepository(database)
    const { created } = await repository.saveCell(
      '2026-03-02',
      'adults',
      'breakfast',
      [{ title: 'Porridge' }, { title: 'Toast' }],
    )
    const { deletedIds } = await repository.saveCell(
      '2026-03-02',
      'adults',
      'breakfast',
      [],
    )
    expect(deletedIds).toHaveLength(2)
    await repository.restoreEntries(deletedIds)

    expect(
      (await repository.listCell('2026-03-02', 'adults', 'breakfast')).map(
        ({ id }) => id,
      ),
    ).toEqual(created.map(({ id }) => id))
  })

  it('orders a cell by order and then createdAt', async () => {
    const repository = new DexiePlanRepository(database)
    await database.planEntries.bulkPut([
      makePlanEntry({
        id: 'later-created',
        title: 'Later',
        order: 1,
        deleted: false,
        createdAt: '2026-03-02T10:00:00.000Z',
      }),
      makePlanEntry({
        id: 'same-order-later',
        title: 'Same order, later',
        order: 0,
        deleted: false,
        createdAt: '2026-03-02T11:00:00.000Z',
      }),
      makePlanEntry({
        id: 'same-order-earlier',
        title: 'Same order, earlier',
        order: 0,
        deleted: false,
        createdAt: '2026-03-02T09:00:00.000Z',
      }),
    ])

    expect(
      (await repository.listCell('2026-03-02', 'adults', 'breakfast')).map(
        ({ id }) => id,
      ),
    ).toEqual(['same-order-earlier', 'same-order-later', 'later-created'])
  })

  it('returns the week sorted by date, meal slot, and cell order', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.saveCell('2026-03-03', 'adults', 'dinner', [
      { title: 'Dinner' },
    ])
    await repository.saveCell('2026-03-02', 'adults', 'lunch', [
      { title: 'Lunch' },
    ])
    await repository.saveCell('2026-03-02', 'adults', 'breakfast', [
      { title: 'Porridge' },
      { title: 'Fruit' },
    ])

    expect(
      (await repository.getWeek('2026-03-02', 'adults')).map(
        ({ title }) => title,
      ),
    ).toEqual(['Porridge', 'Fruit', 'Lunch', 'Dinner'])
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

  it('tracks each new saveCell dish once and does not count unchanged saves', async () => {
    const mealRepository = new DexieMealRepository(database)
    const planRepository = new DexiePlanRepository(database)
    await mealRepository.upsert(makeMeal({ id: 'meal-1', name: 'Pasta' }))
    await mealRepository.upsert(makeMeal({ id: 'meal-2', name: 'Soup' }))

    const initial = await planRepository.saveCell(
      '2026-03-02',
      'adults',
      'lunch',
      [
        { title: 'Pasta', mealId: 'meal-1' },
        { title: 'Soup', mealId: 'meal-2' },
      ],
    )
    const [pasta, soup] = initial.created
    if (!pasta || !soup) {
      throw new Error('Expected both linked dishes to be created.')
    }

    expect(await mealRepository.get('meal-1')).toMatchObject({ useCount: 1 })
    expect(await mealRepository.get('meal-2')).toMatchObject({ useCount: 1 })

    await planRepository.saveCell('2026-03-02', 'adults', 'lunch', [
      { id: pasta.id, title: 'Pasta', mealId: 'meal-1' },
      { id: soup.id, title: 'Soup', mealId: 'meal-2' },
    ])
    expect(await mealRepository.get('meal-1')).toMatchObject({ useCount: 1 })
    expect(await mealRepository.get('meal-2')).toMatchObject({ useCount: 1 })

    await planRepository.saveCell('2026-03-02', 'adults', 'lunch', [
      { id: pasta.id, title: 'Soup', mealId: 'meal-2' },
      { id: soup.id, title: 'Soup', mealId: 'meal-2' },
      { title: 'New pasta', mealId: 'meal-1' },
    ])
    expect(await mealRepository.get('meal-1')).toMatchObject({ useCount: 2 })
    expect(await mealRepository.get('meal-2')).toMatchObject({ useCount: 2 })
  })

  it('copies every dish to the other plan and protects a target unless replacement is confirmed', async () => {
    const repository = new DexiePlanRepository(database)
    const existingTarget = await repository.saveCell(
      '2026-03-02',
      'daughter',
      'dinner',
      [{ title: 'Existing dinner', details: 'Keep until confirmed' }],
    )
    const drafts = [
      { title: 'Pasta', details: 'With tomato sauce', mealId: 'pasta-id' },
      { title: 'Salad', details: 'Green salad', mealId: 'salad-id' },
    ]
    const confirmReplacement = vi.fn(() => false)

    await expect(
      copyCellToPlan(
        repository,
        '2026-03-02',
        'daughter',
        'dinner',
        drafts,
        confirmReplacement,
      ),
    ).resolves.toBe(false)
    expect(confirmReplacement).toHaveBeenCalledOnce()
    expect(
      await repository.listCell('2026-03-02', 'daughter', 'dinner'),
    ).toMatchObject([{ title: 'Existing dinner' }])

    await expect(
      copyCellToPlan(
        repository,
        '2026-03-02',
        'daughter',
        'dinner',
        drafts,
        () => true,
      ),
    ).resolves.toBe(true)
    expect(
      await repository.listCell('2026-03-02', 'daughter', 'dinner'),
    ).toMatchObject([
      {
        title: 'Pasta',
        details: 'With tomato sauce',
        mealId: 'pasta-id',
        order: 0,
      },
      { title: 'Salad', details: 'Green salad', mealId: 'salad-id', order: 1 },
    ])
    expect(
      (await database.planEntries.get(existingTarget.created[0]?.id ?? ''))
        ?.deleted,
    ).toBe(true)
  })

  it('soft deletes all active entries in a week and returns them for undo', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.upsertEntry(
      makePlanEntry({ id: 'breakfast', title: 'Porridge', order: 0 }),
    )
    await repository.upsertEntry(
      makePlanEntry({
        id: 'breakfast-fruit',
        title: 'Fruit',
        order: 1,
      }),
    )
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
      'breakfast-fruit',
      'dinner',
    ])
    expect(await repository.getWeek('2026-03-02', 'adults')).toEqual([])
    expect(await repository.getWeek('2026-03-02', 'daughter')).toHaveLength(1)
    expect((await database.planEntries.get('breakfast'))?.deleted).toBe(true)
    expect((await database.planEntries.get('breakfast-fruit'))?.deleted).toBe(
      true,
    )
    expect((await database.planEntries.get('dinner'))?.deleted).toBe(true)

    await repository.restoreEntries(cleared.map((entry) => entry.id))
    expect(
      await repository.listCell('2026-03-02', 'adults', 'breakfast'),
    ).toEqual([
      expect.objectContaining({ id: 'breakfast', order: 0 }),
      expect.objectContaining({ id: 'breakfast-fruit', order: 1 }),
    ])
  })

  it('copies only into empty cells in fill_empty mode', async () => {
    const repository = new DexiePlanRepository(database)
    await repository.saveCell('2026-03-02', 'adults', 'breakfast', [
      { title: 'Porridge' },
      { title: 'Fruit' },
    ])
    await repository.saveCell('2026-03-03', 'adults', 'dinner', [
      { title: 'Soup' },
      { title: 'Salad' },
    ])
    await repository.saveCell('2026-03-09', 'adults', 'breakfast', [
      { title: 'Pancakes' },
      { title: 'Yogurt' },
    ])
    const existingTargetCell = await repository.listCell(
      '2026-03-09',
      'adults',
      'breakfast',
    )

    await repository.copyWeek(
      '2026-03-02',
      '2026-03-09',
      'adults',
      'fill_empty',
    )

    const copiedWeek = await repository.getWeek('2026-03-09', 'adults')
    expect(copiedWeek).toHaveLength(4)
    expect(
      await repository.listCell('2026-03-09', 'adults', 'breakfast'),
    ).toEqual(existingTargetCell)
    expect(copiedWeek).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: 'Pancakes',
          date: '2026-03-09',
        }),
        expect.objectContaining({
          title: 'Yogurt',
          date: '2026-03-09',
        }),
        expect.objectContaining({
          weekStart: '2026-03-09',
          date: '2026-03-10',
          title: 'Soup',
          order: 0,
          deleted: false,
        }),
        expect.objectContaining({
          weekStart: '2026-03-09',
          date: '2026-03-10',
          title: 'Salad',
          order: 1,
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
    await repository.saveCell('2026-03-02', 'adults', 'breakfast', [
      { title: 'Porridge' },
      { title: 'Fruit' },
    ])
    await repository.saveCell('2026-03-09', 'adults', 'breakfast', [
      { title: 'Old porridge' },
      { title: 'Old toast' },
    ])
    const oldTarget = await repository.listCell(
      '2026-03-09',
      'adults',
      'breakfast',
    )

    await repository.copyWeek(
      '2026-03-02',
      '2026-03-09',
      'adults',
      'replace',
    )

    for (const entry of oldTarget) {
      expect((await database.planEntries.get(entry.id))?.deleted).toBe(true)
    }
    expect(
      await repository.listCell('2026-03-09', 'adults', 'breakfast'),
    ).toEqual([
      expect.objectContaining({
        weekStart: '2026-03-09',
        date: '2026-03-09',
        title: 'Porridge',
        order: 0,
        deleted: false,
      }),
      expect.objectContaining({
        weekStart: '2026-03-09',
        date: '2026-03-09',
        title: 'Fruit',
        order: 1,
        deleted: false,
      }),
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
