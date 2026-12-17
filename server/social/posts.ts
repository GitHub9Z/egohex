// 对外保留原有导入路径。内部模块直接依赖具体实现，避免从这里回引。
export { hydratePosts } from './posts/hydrate'
export { listFeed } from './posts/feed'
export { getPost, countUserPosts, type PostReader, recordPostView, listPostReaders } from './posts/read'
export { createPost, createRepost, deletePost, updatePost, setServiceStatus, parsePostCreatedAt } from './posts/write'
export { likePost, unlikePost, sharePost, addComment, listComments, toggleCommentLike, deleteComment, endorsePost } from './posts/interactions'
export { searchOpenServicePosts, searchPostsForSearch } from './posts/search'
