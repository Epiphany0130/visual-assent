# collaborative-editing Specification

## Purpose

让有编辑权限的用户在同一张图片的实时房间里看到彼此的缩放与旋转操作，通过编辑锁避免并发冲突，并明确协同结果是预览而非持久化编辑。

## Requirements

### Requirement: 房间适用范围
The collaboration room SHALL be available only for pictures in the public gallery or in a team space. Pictures in a private space SHALL NOT expose the room entry.

#### Scenario: 公共图片可进入
- **WHEN** a logged-in user with `picture:edit` opens a public picture
- **THEN** the collaboration entry is available

#### Scenario: 团队空间图片可进入
- **WHEN** a team-space member with `picture:edit` opens a picture
- **THEN** the collaboration entry is available

#### Scenario: 私有空间图片不可进入
- **WHEN** a picture belongs to a private space
- **THEN** the collaboration entry is not rendered and the backend would reject the handshake

### Requirement: 进入与退出房间
The room SHALL connect to the backend collaboration endpoint with the picture identifier, SHALL require a logged-in session, and SHALL close the connection when the user leaves the room.

#### Scenario: 进入房间
- **WHEN** the user enters the room for an eligible picture
- **THEN** the app opens the collaboration connection and shows the picture with a participants and activity panel

#### Scenario: 未登录或无权限
- **WHEN** the connection is rejected because the session is missing or `picture:edit` is absent
- **THEN** the app shows a permission message and returns to the picture detail page

#### Scenario: 离开房间
- **WHEN** the user navigates away or closes the room
- **THEN** the app closes the connection and stops applying remote actions

### Requirement: 编辑锁
The room SHALL let a participant request the edit lock. Only the participant holding the lock SHALL be able to execute zoom and rotate actions; other participants SHALL be read-only and SHALL see that another user is editing.

#### Scenario: 获取编辑锁
- **WHEN** the user requests editing and the server confirms with an enter-edit message
- **THEN** the zoom and rotate controls become enabled for that user

#### Scenario: 编辑锁被占用
- **WHEN** the user requests editing and the server does not confirm within a short timeout
- **THEN** the room enters read-only mode and shows that another participant is editing

#### Scenario: 编辑者身份未知
- **WHEN** the user joined after another participant had already taken the lock
- **THEN** the room shows a generic "someone is editing" state and replaces it with the participant's name once an edit action or exit message reveals it

#### Scenario: 释放编辑锁
- **WHEN** the lock holder exits editing or leaves the room
- **THEN** the room shows the lock as released and allows another participant to request it

### Requirement: 同步缩放与旋转
The room SHALL broadcast zoom-in, zoom-out, rotate-left, and rotate-right actions performed by the lock holder, and SHALL apply remote actions to every other participant's image view.

#### Scenario: 本地执行动作
- **WHEN** the lock holder activates zoom or rotate
- **THEN** the local image updates immediately and the action is sent to the room

#### Scenario: 接收远端动作
- **WHEN** another participant receives an edit action message
- **THEN** the image view applies the same zoom or rotation without duplicating the sender's local change

#### Scenario: 不在编辑态
- **WHEN** a read-only participant attempts a zoom or rotate action
- **THEN** the action is disabled and no message is sent

### Requirement: 房间消息与连接状态
The room SHALL display join, leave, enter-edit, exit-edit, and error messages, and SHALL show a clear connection state when the socket is connecting, connected, reconnecting, or disconnected.

#### Scenario: 参与者加入
- **WHEN** a participant joins
- **THEN** the activity panel shows that the participant joined

#### Scenario: 连接断开
- **WHEN** the socket closes unexpectedly
- **THEN** the room shows a disconnected state and offers a reconnect action

#### Scenario: 重连成功
- **WHEN** the reconnect succeeds
- **THEN** the room refreshes the connection state and continues receiving actions

### Requirement: 不落盘说明
The room SHALL state clearly that zoom and rotation are shared in real time for preview only and are not saved to the picture asset. Leaving the room SHALL NOT alter the stored image.

#### Scenario: 进入时告知
- **WHEN** the user opens the room
- **THEN** a persistent note explains that edits are preview-only and are not persisted

#### Scenario: 离开后图片不变
- **WHEN** the user leaves the room after zooming or rotating
- **THEN** the picture detail page shows the original stored image

### Requirement: 降级与边界
If the collaboration connection cannot be established, the picture detail page SHALL remain usable in a read-only mode and SHALL NOT block viewing, downloading, or sharing.

#### Scenario: WebSocket 不可用
- **WHEN** the collaboration endpoint is unreachable
- **THEN** the room shows an unavailable state and the user can return to the detail page

#### Scenario: 图片已被删除
- **WHEN** the picture no longer exists at connection time
- **THEN** the room reports that the picture is unavailable and stops reconnecting
