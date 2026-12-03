# spaces Specification

## Purpose

让登录用户在私有空间或团队空间中创建、浏览、上传、管理成员、查看分析并维护空间本身，所有写操作都受空间角色权限约束。

## Requirements

### Requirement: 我的空间
The workspace SHALL list spaces the user owns and spaces the user has joined as separate views, SHALL show name, level, type, and picture count for each, and SHALL provide an entry to create a space.

#### Scenario: 我创建的空间
- **WHEN** the user opens the "owned" view
- **THEN** the page lists spaces whose owner is the current user

#### Scenario: 我加入的空间
- **WHEN** the user opens the "joined" view
- **THEN** the page lists team spaces returned by the membership endpoint with the user's role

#### Scenario: 没有空间
- **WHEN** both views contain zero spaces
- **THEN** the page shows an empty state with a primary action to create a space

### Requirement: 创建空间
The frontend SHALL provide a create-space form with name, description, level, and type. It SHALL show the limits of each level, validate required fields, and navigate to the new space on success.

#### Scenario: 创建成功
- **WHEN** the user submits a valid name and selects a level
- **THEN** the app creates the space and navigates to its detail page

#### Scenario: 查看等级额度
- **WHEN** the user changes the space level
- **THEN** the form shows that level's maximum picture count and storage size

#### Scenario: 名称为空
- **WHEN** the user submits without a name
- **THEN** the form blocks submission and shows a field-level error

### Requirement: 空间详情与概览
The space detail page SHALL show name, description, level, type, owner, used storage, used picture count, and the corresponding limits. It SHALL expose picture, upload, member, and analysis tabs according to the space's `permissionList`.

#### Scenario: 空间用量
- **WHEN** the user opens a space detail page
- **THEN** the header shows used count and size against the configured maximums

#### Scenario: 权限决定标签页
- **WHEN** the space permission list does not contain `spaceUser:manage`
- **THEN** the members tab is not rendered

#### Scenario: 上传权限缺失
- **WHEN** the space permission list does not contain `picture:upload`
- **THEN** the upload tab and upload entry are not rendered

### Requirement: 空间图片列表
The space picture view SHALL list the pictures in the current space with pagination, text search, and category or tag filtering, and SHALL expose per-picture actions according to the returned `permissionList`.

#### Scenario: 查看空间图片
- **WHEN** the user opens the pictures tab of a space with view permission
- **THEN** the page loads the first page of pictures scoped to that space

#### Scenario: 空间内搜索
- **WHEN** the user submits a search text in a space
- **THEN** the list resets to the first page and shows only matching pictures inside that space

#### Scenario: 无查看权限
- **WHEN** the user lacks `picture:view` for the space
- **THEN** the page shows a permission-denied state instead of the picture grid

### Requirement: 上传图片
The upload view SHALL support a single file, a remote URL, and multiple local files. It SHALL enforce the 10 MB per-file limit, show per-file progress and per-file errors, apply a project name to batch uploads, and refresh the picture list after success.

#### Scenario: 单文件上传
- **WHEN** the user drops or selects one valid image file
- **THEN** the app uploads it to the current space and shows progress and a success result

#### Scenario: 批量上传自动命名
- **WHEN** the user uploads multiple files with a project name
- **THEN** the backend names them with the project prefix and the app reports each file's outcome

#### Scenario: 文件过大
- **WHEN** a selected file exceeds 10 MB
- **THEN** the app rejects that file before upload and keeps the other valid files usable

#### Scenario: 额度不足
- **WHEN** the space is at its picture-count or storage limit
- **THEN** the app warns before upload and surfaces the backend quota error if the upload is attempted

#### Scenario: 通过 URL 上传
- **WHEN** the user submits a valid image URL
- **THEN** the app uploads by URL and adds the resulting picture to the space

### Requirement: 成员管理
The members view SHALL list members with user information, role, and join time. Users with `spaceUser:manage` SHALL be able to find a user by account, add them with a role, change a role, and remove a member.

#### Scenario: 添加成员
- **WHEN** the manager enters an account, finds the matching user, and chooses a role
- **THEN** the user is added to the space and appears in the member list

#### Scenario: 修改角色
- **WHEN** the manager changes a member from viewer to editor
- **THEN** the member's row reflects the new role and the change is persisted

#### Scenario: 移除成员
- **WHEN** the manager removes a member and confirms
- **THEN** the member disappears from the list and loses access to the space

#### Scenario: 保护最后一位管理员
- **WHEN** the manager attempts to remove or demote the only remaining space admin
- **THEN** the app blocks the action and explains that at least one admin is required

### Requirement: 空间分析
The analysis view SHALL present storage and count usage, category distribution, tag distribution, size distribution, and upload activity over time, using charts with empty and loading states.

#### Scenario: 分析数据加载
- **WHEN** the user opens the analysis tab with view permission
- **THEN** the usage, category, tag, size, and activity charts render from the analysis endpoints

#### Scenario: 没有数据
- **WHEN** the space has no pictures
- **THEN** each chart shows an empty state rather than an axis with misleading values

#### Scenario: 切换时间维度
- **WHEN** the user switches the activity dimension between day, week, and month
- **THEN** the upload activity chart reloads for the selected dimension

### Requirement: 空间编辑与删除
The space owner or an admin SHALL be able to edit the space name and description, and to delete the space after a confirmation that states the cascade effect on its pictures.

#### Scenario: 编辑空间
- **WHEN** the owner saves a new name or description
- **THEN** the detail header reflects the new values

#### Scenario: 删除空间
- **WHEN** the owner confirms deletion
- **THEN** the app warns that all pictures in the space will be removed, deletes the space, and navigates back to my spaces

#### Scenario: 无权限编辑
- **WHEN** a non-owner member without admin rights opens the space
- **THEN** the edit and delete actions are not rendered
