'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, Loader2, Upload, Video } from 'lucide-react'
import { createCourse } from '@/api/courses'
import { uploadImage, uploadVideo } from '@/api/social'
import { useToast } from '@/components/Toast'
import { useAuth } from '@/context/AuthContext'
import { PageShell } from '@/components/social/PageShell'
import './Courses.css'

type UploadState = { preview: string; url?: string; progress: number }

export function CourseEditorPage() {
  const router = useRouter()
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [category, setCategory] = useState('')
  const [price, setPrice] = useState('0')
  const [description, setDescription] = useState('')
  const [cover, setCover] = useState<UploadState | null>(null)
  const [video, setVideo] = useState<UploadState | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onCover = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast('请选择图片作为课程封面')
      return
    }
    const preview = URL.createObjectURL(file)
    setCover({ preview, progress: 0 })
    try {
      const res = await uploadImage(file, 'post', (progress) =>
        setCover((cur) => (cur ? { ...cur, progress } : cur)),
      )
      setCover({ preview, url: res.url, progress: 100 })
    } catch (e) {
      URL.revokeObjectURL(preview)
      setCover(null)
      toast(e instanceof Error ? e.message : '封面上传失败')
    }
  }

  const onVideo = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('video/') && !/\.(mp4|m4v|mov|webm)$/i.test(file.name)) {
      toast('请选择 MP4 或 WebM 视频')
      return
    }
    if (file.size > 120 * 1024 * 1024) {
      toast('视频不能超过 120MB')
      return
    }
    const preview = URL.createObjectURL(file)
    setVideo({ preview, progress: 0 })
    try {
      const res = await uploadVideo(file, (progress) =>
        setVideo((cur) => (cur ? { ...cur, progress } : cur)),
      )
      setVideo({ preview, url: res.url, progress: 100 })
    } catch (e) {
      URL.revokeObjectURL(preview)
      setVideo(null)
      toast(e instanceof Error ? e.message : '视频上传失败')
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (!title.trim()) {
      toast('请填写课程标题')
      return
    }
    if (!description.trim() && !video?.url) {
      toast('请填写课程介绍或上传课程视频')
      return
    }
    const value = Number(price)
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0 || value > 100000) {
      toast('课程价格需为 0 到 100000 的整数火花')
      return
    }
    if (cover && !cover.url) {
      toast('封面上传中，请稍候')
      return
    }
    if (video && !video.url) {
      toast('视频上传中，请稍候')
      return
    }
    setSubmitting(true)
    try {
      const course = await createCourse({
        title: title.trim(),
        summary: summary.trim(),
        category: category.trim(),
        price: value,
        description: description.trim(),
        ...(cover?.url ? { coverUrl: cover.url } : {}),
        ...(video?.url ? { videoUrl: video.url } : {}),
      })
      toast('课程已发布')
      router.push(`/courses/${encodeURIComponent(course.id)}`)
    } catch (err) {
      toast(err instanceof Error ? err.message : '发布失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  if (authLoading) {
    return (
      <PageShell title="上传课程" backFallback="/courses">
        <div className="courses-loading">
          <Loader2 size={18} className="animate-spin" aria-hidden />
          正在检查登录状态…
        </div>
      </PageShell>
    )
  }

  if (!user) {
    return (
      <PageShell title="上传课程" backFallback="/courses">
        <div className="course-lock">
          <h2 className="course-lock__title">登录后上传课程</h2>
          <p>上传课程需要先登录 EgoHex 账号，课程收入会进入你的火花余额。</p>
          <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn({ deferWelcome: true })}>
            登录
          </button>
        </div>
      </PageShell>
    )
  }

  return (
    <PageShell title="上传课程" backFallback="/courses">
      <form className="course-editor" onSubmit={(e) => void submit(e)}>
        <div className="course-editor__card">
          <label className="course-field">
            课程标题
            <input
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：30 分钟学会用 AI 做用户调研"
            />
            <small>{title.length} / 80</small>
          </label>
          <label className="course-field">
            一句话简介
            <input
              type="text"
              value={summary}
              maxLength={200}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="告诉学员这门课能解决什么问题"
            />
            <small>{summary.length} / 200</small>
          </label>
          <label className="course-field">
            分类
            <input
              type="text"
              value={category}
              maxLength={24}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="例如：产品 / AI / 职业成长"
            />
          </label>
          <div className="course-field">
            课程价格
            <div className="course-price-row">
              <input
                type="number"
                min={0}
                max={100000}
                step={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              <span>火花</span>
              <button
                type="button"
                className={Number(price) === 0 ? 'is-active' : ''}
                onClick={() => setPrice('0')}
              >
                免费
              </button>
              <button
                type="button"
                className={Number(price) > 0 ? 'is-active' : ''}
                onClick={() => setPrice((cur) => (Number(cur) > 0 ? cur : '10'))}
              >
                付费
              </button>
            </div>
            <small>0 表示免费；付费课程由学员用火花解锁，收入 100% 进入你的火花余额。</small>
          </div>
        </div>

        <div className="course-editor__card">
          <div className="course-field">
            课程封面
            <div className="course-upload">
              {cover ? (
                <div className="course-upload__preview">
                  <img src={cover.url ?? cover.preview} alt="课程封面预览" />
                  {!cover.url ? <span className="course-editor__status">上传中 {cover.progress}%</span> : null}
                  <button
                    type="button"
                    className="course-upload__remove"
                    aria-label="移除封面"
                    onClick={() => {
                      URL.revokeObjectURL(cover.preview)
                      setCover(null)
                    }}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <label className="course-upload__drop">
                  <ImagePlus size={18} aria-hidden />
                  上传课程封面（建议 16:9 横图）
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      void onCover(e.target.files?.[0])
                      e.currentTarget.value = ''
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          <div className="course-field">
            课程视频（可选）
            <div className="course-upload">
              {video ? (
                <div className="course-upload__preview">
                  <video src={video.url ?? video.preview} controls playsInline preload="metadata" />
                  {!video.url ? <span className="course-editor__status">上传中 {video.progress}%</span> : null}
                  <button
                    type="button"
                    className="course-upload__remove"
                    aria-label="移除视频"
                    onClick={() => {
                      URL.revokeObjectURL(video.preview)
                      setVideo(null)
                    }}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <label className="course-upload__drop">
                  <Video size={18} aria-hidden />
                  上传 MP4 / WebM 视频（最大 120MB）
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/*"
                    onChange={(e) => {
                      void onVideo(e.target.files?.[0])
                      e.currentTarget.value = ''
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          <label className="course-field">
            课程介绍
            <textarea
              rows={8}
              value={description}
              maxLength={5000}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="写下课程内容、适合人群、学习收获和注意事项…"
            />
            <small>{description.length} / 5000</small>
          </label>
        </div>

        <div className="course-editor__footer">
          <span className="course-editor__status">
            {cover && !cover.url ? '封面上传中…' : video && !video.url ? '视频上传中…' : '发布后所有用户都能看到课程'}
          </span>
          <button type="button" className="s-btn" onClick={() => router.push('/courses')}>
            取消
          </button>
          <button type="submit" className="s-btn s-btn--primary" disabled={submitting}>
            {submitting ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Upload size={16} aria-hidden />}
            {submitting ? '发布中…' : '发布课程'}
          </button>
        </div>
      </form>
    </PageShell>
  )
}
