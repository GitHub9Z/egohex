'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BookOpen, Loader2, Plus, Sparkles } from 'lucide-react'
import { fetchCourses } from '@/api/courses'
import { AvatarImage } from '@/components/AvatarImage'
import { EmptyState } from '@/components/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { PageShell } from '@/components/social/PageShell'
import type { CourseView } from '@/types/course'
import './Courses.css'

type Tab = 'all' | 'official' | 'mine' | 'enrolled'

const tabs: { key: Tab; label: string }[] = [
  { key: 'all', label: '全部课程' },
  { key: 'official', label: '官方课程' },
  { key: 'mine', label: '我上传的' },
  { key: 'enrolled', label: '已购课程' },
]

function priceLabel(price: number) {
  return price === 0 ? '免费' : `${price} 火花`
}

function CourseCard({ course }: { course: CourseView }) {
  return (
    <Link href={`/courses/${encodeURIComponent(course.id)}`} className="course-card">
      <div className="course-card__cover">
        {course.coverUrl ? (
          <img src={course.coverUrl} alt="" loading="lazy" />
        ) : (
          <BookOpen size={42} strokeWidth={1.4} aria-hidden />
        )}
        {course.official ? <span className="course-card__official">官方</span> : null}
        <span className={`course-card__badge${course.price === 0 ? ' is-free' : ''}`}>
          {priceLabel(course.price)}
        </span>
      </div>
      <div className="course-card__body">
        <h3 className="course-card__title">{course.title}</h3>
        <p className="course-card__summary">
          {course.summary || (course.locked ? '付费课程，解锁后查看完整内容。' : '作者还没有填写课程简介。')}
        </p>
        <div className="course-card__meta">
          <span className="course-card__author">
            <AvatarImage src={course.authorAvatar} alt="" />
            <span>{course.authorName}</span>
          </span>
          {course.owned ? (
            <span className="course-card__state is-owned">我的课程</span>
          ) : course.purchased && course.price > 0 ? (
            <span className="course-card__state">已购买</span>
          ) : course.price === 0 ? (
            <span className="course-card__state">免费学习</span>
          ) : (
            <span>付费课程</span>
          )}
        </div>
      </div>
    </Link>
  )
}

export function CoursesPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('all')
  const [courses, setCourses] = useState<CourseView[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    async (nextTab: Tab, nextCursor: string | undefined, append: boolean) => {
      if (nextTab !== 'all' && nextTab !== 'official' && !user) {
        setCourses([])
        setCursor(null)
        setLoading(false)
        return
      }
      if (append) setMore(true)
      else setLoading(true)
      setError('')
      try {
        const data = await fetchCourses({
          official: nextTab === 'official',
          mine: nextTab === 'mine',
          enrolled: nextTab === 'enrolled',
          cursor: nextCursor,
        })
        setCourses((current) => (append ? [...current, ...data.courses] : data.courses))
        setCursor(data.nextCursor)
      } catch (e) {
        setError(e instanceof Error ? e.message : '课程加载失败')
      } finally {
        setLoading(false)
        setMore(false)
      }
    },
    [user],
  )

  useEffect(() => {
    if (authLoading) return
    void load(tab, undefined, false)
  }, [authLoading, load, tab])

  const openUpload = () => {
    if (user) router.push('/courses/new')
    else requestSignIn({ onSuccess: () => router.push('/courses/new') })
  }

  const selectTab = (next: Tab) => {
    if (next !== 'all' && next !== 'official' && !user) {
      requestSignIn({ onSuccess: () => setTab(next) })
      return
    }
    setTab(next)
  }

  return (
    <PageShell
      title="课程"
      backFallback="/me"
      actions={
        <button type="button" className="s-btn s-btn--primary" onClick={openUpload}>
          <Plus size={16} aria-hidden />
          上传课程
        </button>
      }
    >
      <div className="courses-page">
        <section className="courses-hero">
          <span className="courses-hero__eyebrow">
            <Sparkles size={13} aria-hidden />
            EgoHex 课程
          </span>
          <h1>把你会的事，讲给需要的人</h1>
          <p>上传免费或付费课程，分享你的经验与方法。付费课程使用站内火花解锁，收入 100% 归作者。</p>
          <div className="courses-hero__points">
            <span>免费 / 付费自由设置</span>
            <span>支持封面、视频与图文介绍</span>
            <span>火花支付，即时解锁</span>
          </div>
        </section>

        <div className="courses-toolbar">
          <div className="courses-tabs" role="tablist" aria-label="课程分类">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={tab === item.key ? 'is-active' : ''}
                onClick={() => selectTab(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="courses-hero__points" style={{ margin: 0 }}>
            <span style={{ background: '#f0f3f7', color: '#56606c' }}>
              共 {courses.length} 门课程
            </span>
          </span>
        </div>

        {error ? <div className="courses-error">{error}</div> : null}

        {loading ? (
          <div className="courses-loading">
            <Loader2 size={18} className="animate-spin" aria-hidden />
            正在加载课程…
          </div>
        ) : courses.length ? (
          <>
            <div className="courses-grid">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
            {cursor ? (
              <div className="courses-more">
                <button
                  type="button"
                  className="s-btn"
                  disabled={more}
                  onClick={() => void load(tab, cursor, true)}
                >
                  {more ? '加载中…' : '加载更多'}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <EmptyState
            title={
              tab === 'official'
                ? '官方课程准备中'
                : tab === 'mine'
                  ? '还没有上传课程'
                  : tab === 'enrolled'
                    ? '还没有已购课程'
                    : '还没有课程'
            }
            description={
              tab === 'official'
                ? '官方正在整理各行业的免费 AI 课程。'
                : tab === 'mine'
                  ? '把你擅长的事情整理成一门课，免费或付费分享给大家。'
                  : tab === 'enrolled'
                    ? '去全部课程看看，找到想学的内容。'
                    : '成为第一个上传课程的人。'
            }
            inCard
          >
            <button type="button" className="s-btn s-btn--primary" onClick={openUpload}>
              <Plus size={16} aria-hidden />
              上传课程
            </button>
          </EmptyState>
        )}
      </div>
    </PageShell>
  )
}
