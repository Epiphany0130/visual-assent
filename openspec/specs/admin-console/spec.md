# admin-console Specification

## Purpose

为管理员提供统一的后台，用于管理用户、审核图片、维护空间、处理流转、检索操作日志并查看全站分析。

## Requirements

### Requirement: 后台入口与布局
The admin console SHALL be reachable only by users with the `admin` role and SHALL use a dedicated admin layout with a persistent sidebar, breadcrumbs, and a visible return-to-workspace entry.

#### Scenario: 管理员进入后台
- **WHEN** an admin opens an admin route
- **THEN** the admin layout renders with the current section highlighted

#### Scenario: 非管理员访问
- **WHEN** a non-admin user opens an admin route
- **THEN** the app shows a permission-denied page and does not render admin data

### Requirement: 用户管理
The admin console SHALL list users with pagination and filters for identifier, name, account, profile, and role. It SHALL support creating a user, editing user profile fields, changing the role among user, admin, and ban, and deleting a user with confirmation.

#### Scenario: 筛选用户
- **WHEN** the admin enters an account fragment and submits
- **THEN** the list resets to the first page and shows matching users

#### Scenario: 创建用户
- **WHEN** the admin submits a unique account
- **THEN** the user is created with the backend default password and appears in the list

#### Scenario: 修改角色
- **WHEN** the admin changes a user's role to ban or admin
- **THEN** the list reflects the new role after the update succeeds

#### Scenario: 删除用户
- **WHEN** the admin confirms deletion
- **THEN** the user is removed from the list and the app reports success

#### Scenario: 默认密码提示
- **WHEN** the admin creates a user
- **THEN** the success message states that the initial password is the backend default and should be changed after first login

### Requirement: 图片管理
The admin console SHALL list all pictures with pagination and filters for identifier, name, category, tags, review status, uploader, and space. It SHALL support viewing, editing, deleting, and reviewing a picture.

#### Scenario: 按审核状态筛选
- **WHEN** the admin selects pending review
- **THEN** the list shows only pictures with review status pending

#### Scenario: 审核通过
- **WHEN** the admin approves a pending picture with an optional message
- **THEN** the picture's review status becomes approved and the row updates

#### Scenario: 审核拒绝
- **WHEN** the admin rejects a picture with a message
- **THEN** the picture's review status becomes rejected and the message is stored

#### Scenario: 批量抓取
- **WHEN** the admin submits a search text, count, name prefix, and optional space
- **THEN** the app reports how many pictures were fetched and refreshes the list

### Requirement: 空间管理
The admin console SHALL list spaces with pagination and filters for identifier, owner, name, level, and type. It SHALL support editing the space name, description, level, maximum size, and maximum count, and deleting a space with a cascade warning.

#### Scenario: 调整空间额度
- **WHEN** the admin saves a new maximum count or size
- **THEN** the space list and detail reflect the new limits

#### Scenario: 删除空间
- **WHEN** the admin confirms deletion and the cascade warning
- **THEN** the space and its pictures are removed and the list refreshes

### Requirement: 流转审批入口
The admin console SHALL provide a pending-transfer queue and a full transfer record list. It SHALL allow the admin to inspect a transfer and approve or reject it with a message.

#### Scenario: 待审列表
- **WHEN** the admin opens the pending transfer queue
- **THEN** only transfers with pending review status are listed

#### Scenario: 审批流转
- **WHEN** the admin approves or rejects a pending transfer with a message
- **THEN** the record leaves the pending queue and its status updates

#### Scenario: 查看全部记录
- **WHEN** the admin opens the full transfer list
- **THEN** records of all review statuses are listed with filters

### Requirement: 操作日志
The admin console SHALL list operation logs with pagination and filters for user, operation type, target type, target name, space, status, and free-text search. It SHALL show a detail view that formats structured operation details for reading.

#### Scenario: 按操作类型筛选
- **WHEN** the admin selects an operation type such as upload or delete
- **THEN** only matching log entries are listed

#### Scenario: 查看日志详情
- **WHEN** the admin opens a log entry
- **THEN** a drawer shows the actor, target, IP, time, status, and formatted operation detail

#### Scenario: 日志列表为空
- **WHEN** no log entry matches the filters
- **THEN** the page shows an empty state that keeps the filter bar visible

### Requirement: 全站分析
The admin console SHALL present global usage analysis, space ranking, and upload activity across all spaces, with a configurable top-N ranking and time dimension.

#### Scenario: 空间排行
- **WHEN** the admin opens the ranking view with a top-N value
- **THEN** the chart lists the top N spaces by usage in descending order

#### Scenario: 上传行为分析
- **WHEN** the admin selects a day, week, or month dimension
- **THEN** the activity chart reloads for the selected dimension

#### Scenario: 无全局数据
- **WHEN** the platform has no pictures or spaces
- **THEN** the analysis view shows zero-state charts instead of failing

### Requirement: 审计与安全
Destructive admin actions SHALL require confirmation. The admin console SHALL not display passwords or session identifiers, and SHALL handle a lost admin session by redirecting to login.

#### Scenario: 危险操作确认
- **WHEN** the admin triggers delete on a user, picture, or space
- **THEN** a confirmation dialog names the object and the cascade effect before the request is sent

#### Scenario: 会话失效
- **WHEN** an admin request reports an expired session
- **THEN** the admin console stops loading data and redirects to login
