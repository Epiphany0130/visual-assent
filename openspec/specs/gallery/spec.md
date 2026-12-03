# gallery Specification

## Purpose

让访客浏览与检索公共图库中的图片，查看完整元数据，并完成下载、分享以及按权限开放的管理动作。

## Requirements

### Requirement: 图库浏览与分页
The public gallery SHALL display pictures in a responsive grid or waterfall, SHALL request at most 20 records per page, and SHALL use explicit pagination (previous/next and page numbers) instead of infinite scrolling. Changing page SHALL update the `page` URL parameter and render only that page of records.

#### Scenario: 首屏加载
- **WHEN** a visitor opens the gallery
- **THEN** the first page renders with skeleton placeholders followed by picture cards

#### Scenario: 分页导航
- **WHEN** the visitor clicks a page number or the next/previous control
- **THEN** only the selected page of records is requested and rendered, and the URL carries the matching `page` parameter

#### Scenario: 最后一页
- **WHEN** the visitor is on the last page
- **THEN** the next control is disabled and no further page is requested

#### Scenario: 图库为空
- **WHEN** the public gallery returns zero pictures
- **THEN** the page shows an empty state that explains the library has no public pictures yet

### Requirement: 搜索与筛选
The gallery SHALL support text search across picture name and introduction, category filtering, tag filtering, and result sorting. Active filters SHALL be visible and individually removable.

#### Scenario: 文本搜索
- **WHEN** the visitor submits a non-empty search text
- **THEN** the gallery resets to the first page and shows only matching pictures

#### Scenario: 组合筛选
- **WHEN** the visitor selects a category and one or more tags
- **THEN** all conditions apply together and the result count updates

#### Scenario: 清除筛选
- **WHEN** the visitor activates clear-all
- **THEN** the search text, category, tags, and sort return to their defaults and the first page reloads

### Requirement: 以图搜图
The gallery SHALL let a logged-in user submit an image file to find visually similar pictures and SHALL show the similarity result set with the submitted image as context.

#### Scenario: 上传图片搜索
- **WHEN** the user selects a valid image file and starts the search
- **THEN** the app shows the uploaded preview and a loading state, then renders the similar pictures

#### Scenario: 非法文件
- **WHEN** the selected file is not an image or exceeds the allowed size
- **THEN** the app rejects it before upload and explains the accepted formats and size limit

#### Scenario: 无相似结果
- **WHEN** the search completes with zero matches
- **THEN** the app shows an empty result state and keeps the submitted image visible for another attempt

### Requirement: 按色搜图
The gallery SHALL let the user pick a dominant color and search for pictures whose dominant color matches, with a visible selected-color state.

#### Scenario: 选择颜色并搜索
- **WHEN** the user selects a color and confirms
- **THEN** the gallery shows pictures matching that color and marks the color as active

#### Scenario: 清除颜色条件
- **WHEN** the user removes the selected color
- **THEN** the gallery returns to the previous search context

### Requirement: 图片详情
The picture detail page SHALL show the full image, name, introduction, category, tags, dimensions, file size, format, dominant color, uploader, creation time, and any available OCR or AI analysis. Missing optional analysis SHALL be omitted rather than shown as an error.

#### Scenario: 完整元数据
- **WHEN** the picture has dimensions, color, OCR, and AI analysis
- **THEN** the detail page renders each section with readable labels

#### Scenario: 缺失分析字段
- **WHEN** the picture has no OCR result or AI analysis
- **THEN** the detail page hides those sections and keeps the rest of the metadata visible

#### Scenario: 图片加载失败
- **WHEN** the image URL cannot be loaded
- **THEN** the detail page shows a fallback panel with the picture name and a retry action

### Requirement: 下载与分享
The picture detail page SHALL let the user download the original image and share it by copying a link or using the native share sheet. Successful downloads and shares SHALL be recorded through the backend log endpoints.

#### Scenario: 下载图片
- **WHEN** the user activates download
- **THEN** the browser downloads or opens the original image and a download log is submitted

#### Scenario: 复制分享链接
- **WHEN** the user activates copy link
- **THEN** the detail page URL is copied and a share log is submitted

#### Scenario: 浏览器不支持原生分享
- **WHEN** the native share API is unavailable
- **THEN** the app falls back to copying the link and informs the user

### Requirement: 按权限展示动作
The detail page SHALL derive edit, delete, transfer, and collaboration entries from the picture's `permissionList`, and SHALL hide any action the current user is not allowed to perform.

#### Scenario: 浏览者
- **WHEN** the picture's permission list contains only `picture:view`
- **THEN** edit, delete, transfer, and collaboration actions are not rendered

#### Scenario: 可编辑
- **WHEN** the permission list contains `picture:edit`
- **THEN** the edit action and the collaboration entry are rendered

#### Scenario: 可流转
- **WHEN** the permission list contains `picture:transfer`
- **THEN** the transfer action is rendered

### Requirement: 搜索状态可回放
The gallery SHALL encode search text, category, tags, sort, and page in the URL query string, and SHALL restore the same result state when the URL is opened again or the user navigates back.

#### Scenario: 复制筛选后的链接
- **WHEN** the user copies the URL while filters are active and opens it in a new tab
- **THEN** the same filters and page are restored and the matching results load

#### Scenario: 浏览器后退
- **WHEN** the user changes filters and then presses the browser back button
- **THEN** the previous filter state and results are restored
