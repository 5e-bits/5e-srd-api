import { Application } from 'express'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import createApp from '@/server'
import { mongodbUri } from '@/util/environmentVariables'
import redisClient from '@/util/RedisClient'

let app: Application
let server: any

afterEach(() => {
  vi.clearAllMocks()
})

beforeAll(async () => {
  await mongoose.connect(mongodbUri)
  await redisClient.connect()
  app = await createApp()
  server = app.listen() // Start the server and store the instance
})

afterAll(async () => {
  await mongoose.disconnect()
  await redisClient.quit()
  server.close()
})

describe('/api/2014/subclasses', () => {
  it('should list subclasses', async () => {
    const res = await request(server).get('/api/2014/subclasses')
    expect(res.statusCode).toEqual(200)
    expect(res.body.results.length).not.toEqual(0)
  })

  describe('with name query', () => {
    it('returns the named object', async () => {
      const indexRes = await request(server).get('/api/2014/subclasses')
      const name = indexRes.body.results[1].name
      const res = await request(server).get(`/api/2014/subclasses?name=${name}`)
      expect(res.statusCode).toEqual(200)
      expect(res.body.results[0].name).toEqual(name)
    })

    it('is case insensitive', async () => {
      const indexRes = await request(server).get('/api/2014/subclasses')
      const name = indexRes.body.results[1].name
      const queryName = name.toLowerCase()
      const res = await request(server).get(`/api/2014/subclasses?name=${queryName}`)
      expect(res.statusCode).toEqual(200)
      expect(res.body.results[0].name).toEqual(name)
    })
  })

  describe('/api/2014/subclasses/:index', () => {
    it('links Life to the Heavy Armor proficiency', async () => {
      const res = await request(server).get('/api/2014/subclasses/life').expect(200)
      const heavyArmor = {
        index: 'heavy-armor',
        name: 'Heavy Armor',
        url: '/api/2014/proficiencies/heavy-armor'
      }
      expect(res.body.proficiencies).toEqual([heavyArmor])

      const proficiency = await request(server).get(res.body.proficiencies[0].url).expect(200)
      expect(proficiency.body).toMatchObject({ ...heavyArmor, type: 'Armor' })
    })

    it.each(['berserker', 'lore'])('returns no fixed proficiencies for %s', async (index) => {
      const res = await request(server).get(`/api/2014/subclasses/${index}`).expect(200)
      expect(res.body.proficiencies ?? []).toEqual([])
    })

    it('should return one object', async () => {
      const indexRes = await request(server).get('/api/2014/subclasses')
      const index = indexRes.body.results[0].index
      const showRes = await request(server).get(`/api/2014/subclasses/${index}`)
      expect(showRes.statusCode).toEqual(200)
      expect(showRes.body.index).toEqual(index)
    })

    describe('with an invalid index', () => {
      it('should return 404', async () => {
        const invalidIndex = 'invalid-index'
        const showRes = await request(server).get(`/api/2014/subclasses/${invalidIndex}`)
        expect(showRes.statusCode).toEqual(404)
      })
    })

    describe('/api/2014/subclasses/:index/levels', () => {
      it('returns objects', async () => {
        const index = 'berserker'
        const res = await request(server).get(`/api/2014/subclasses/${index}/levels`)
        expect(res.statusCode).toEqual(200)
        expect(res.body.length).not.toEqual(0)
      })

      describe('/api/2014/subclasses/:index/levels/:level', () => {
        it('returns objects', async () => {
          const index = 'berserker'
          const level = 3
          const res = await request(server).get(`/api/2014/subclasses/${index}/levels/${level}`)
          expect(res.statusCode).toEqual(200)
          expect(res.body.level).toEqual(level)
        })

        describe('/api/2014/subclasses/:index/levels/:level/features', () => {
          it('returns objects', async () => {
            const index = 'berserker'
            const level = 3
            const res = await request(server).get(
              `/api/2014/subclasses/${index}/levels/${level}/features`
            )
            expect(res.statusCode).toEqual(200)
            expect(res.body.results.length).not.toEqual(0)
          })
        })
      })
    })
  })
})

describe('/graphql/2014', () => {
  it('resolves fixed subclass proficiencies', async () => {
    const res = await request(server)
      .post('/graphql/2014')
      .send({
        query: `{
          life: subclass(index: "life") { proficiencies { index name type } }
          lore: subclass(index: "lore") { proficiencies { index name type } }
        }`
      })
      .expect(200)

    expect(res.body.errors).toBeUndefined()
    expect(res.body.data.life.proficiencies).toEqual([
      { index: 'heavy-armor', name: 'Heavy Armor', type: 'Armor' }
    ])
    expect(res.body.data.lore.proficiencies).toEqual([])
  })
})
