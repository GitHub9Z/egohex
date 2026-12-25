import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'

const mongo = 'data:text/javascript,' + encodeURIComponent(`
  let db
  export const useDb = value => { db = value }
  export const getDb = async () => db
  export const mongoEnabled = () => true
`)
const hooks = loadServerModules(new Map([['@server/db/mongo', mongo]]))
const { useDb } = await import(mongo)
const { createCourse, deleteCourse, getCourse, listCourses, purchaseCourse, updateCourse } =
  await import('../server/courses/index.ts')
const { getPetWallet } = await import('../server/pet/store.ts')
hooks.deregister()

test('课程支持免费和付费解锁，付费收入进入作者火花余额', () =>
  withDatabase(async (db) => {
    useDb(db)
    const author = 'course-author'
    const buyer = 'course-buyer'
    const free = await createCourse(author, {
      title: '免费入门课',
      summary: '先看看',
      description: '这是免费课程内容',
      price: 0,
    })
    assert.equal(free.price, 0)
    assert.equal(free.locked, false)
    assert.equal(free.owned, true)
    assert.equal(free.description, '这是免费课程内容')

    const paid = await createCourse(author, {
      title: '付费进阶课',
      description: '解锁后才能看到的课程正文',
      price: 20,
      category: '产品',
    })
    assert.equal(paid.price, 20)
    assert.equal(paid.owned, true)
    assert.equal(paid.locked, false)

    const locked = await getCourse(paid.id, buyer)
    assert.equal(locked.locked, true)
    assert.equal(locked.description, undefined)
    await assert.rejects(() => purchaseCourse(paid.id, buyer), { status: 409 })

    await db.collection('user_pets').insertOne({
      userId: buyer,
      updatedAt: new Date().toISOString(),
      sales: [{ listingId: 'seed', setId: '1', price: 50, createdAt: new Date().toISOString(), buyer: 'seed', item: {} }],
    })
    const unlocked = await purchaseCourse(paid.id, buyer)
    assert.equal(unlocked.locked, false)
    assert.equal(unlocked.purchased, true)
    assert.equal(unlocked.description, '解锁后才能看到的课程正文')
    assert.equal((await getPetWallet(buyer)).available, 30)
    assert.equal((await getPetWallet(author)).available, 20)

    const again = await purchaseCourse(paid.id, buyer)
    assert.equal(again.purchased, true)
    assert.equal((await getPetWallet(buyer)).available, 30)
    assert.equal((await getPetWallet(author)).available, 20)

    const enrolled = await purchaseCourse(free.id, buyer)
    assert.equal(enrolled.purchased, true)
    assert.equal((await getPetWallet(buyer)).available, 30)

    const mine = await listCourses(author, { mine: true })
    assert.equal(mine.courses.length, 2)
    const bought = await listCourses(buyer, { enrolled: true })
    assert.equal(bought.courses.length, 2)
    assert.equal(bought.courses.find((row) => row.id === paid.id).locked, false)
    assert.equal(bought.courses.find((row) => row.id === paid.id).description, undefined)

    const edited = await updateCourse(paid.id, author, { title: '付费进阶课 2.0', price: 30 })
    assert.equal(edited.title, '付费进阶课 2.0')
    assert.equal(edited.price, 30)
    await assert.rejects(() => updateCourse(paid.id, buyer, { title: '越权' }), { status: 403 })
    await assert.rejects(() => createCourse(author, { title: '', description: 'x', price: 0 }), { status: 400 })
    await assert.rejects(() => createCourse(author, { title: 'x', description: 'x', price: -1 }), { status: 400 })

    await deleteCourse(free.id, author)
    await assert.rejects(() => getCourse(free.id, author), { status: 404 })
  }))

test('官方预设课程与用户课程共用同一套课程结构，覆盖全部一级行业', () =>
  withDatabase(async (db) => {
    useDb(db)
    const official = await listCourses(null, { official: true, limit: 50 })
    assert.equal(official.courses.length, 45)
    assert.equal(new Set(official.courses.map((course) => course.industryId)).size, 20)
    assert.ok(official.courses.every((course) => course.official && course.price === 0 && course.locked === false))
    assert.ok(official.courses.every((course) => course.provider && course.industryName))
    const detail = await getCourse(official.courses[0].id, null)
    assert.equal(detail.official, true)
    assert.equal(detail.price, 0)
    assert.match(detail.externalUrl ?? '', /^https:\/\//)
    assert.ok(detail.description)

    const userCourse = await createCourse('teacher', {
      title: '用户课程',
      description: '用户上传的课程',
      price: 0,
    })
    assert.equal(userCourse.official, false)
    assert.equal(userCourse.externalUrl, undefined)
    assert.equal(userCourse.industryId, undefined)
    assert.equal(userCourse.owned, true)
  }))
