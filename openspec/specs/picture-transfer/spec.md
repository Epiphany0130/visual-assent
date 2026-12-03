# picture-transfer Specification

## Purpose

让有流转权限的用户把图片从一个空间移动到另一个空间或公共图库，并由管理员在后台完成审批和结果追踪。

## Requirements

### Requirement: 发起流转
A user whose picture permission list contains `picture:transfer` SHALL be able to start a transfer from the picture detail page or the space picture list by choosing a target and an optional reason.

#### Scenario: 从图片详情发起
- **WHEN** the user opens the transfer action on a picture they can transfer
- **THEN** a dialog collects the target space and reason and submits the transfer request

#### Scenario: 无流转权限
- **WHEN** the picture permission list does not contain `picture:transfer`
- **THEN** the transfer action is not rendered

#### Scenario: 提交成功
- **WHEN** the transfer request succeeds
- **THEN** the app shows a pending-review state and the transfer record identifier

### Requirement: 目标空间选择
The transfer dialog SHALL let the user choose the public gallery or one of the spaces they can access, SHALL exclude the picture's current space, and SHALL allow searching the options by name.

#### Scenario: 选择公共图库
- **WHEN** the user selects the public gallery as the target
- **THEN** the submitted request omits the target space identifier

#### Scenario: 排除源空间
- **WHEN** the dialog lists target spaces
- **THEN** the picture's current space is not offered as a target

#### Scenario: 目标空间为空
- **WHEN** the user can only access the source space
- **THEN** the dialog explains that another target space or the public gallery is required

### Requirement: 管理员审批
The admin console SHALL list transfers awaiting review and SHALL let an admin approve or reject a transfer with an optional message. Approval SHALL move the picture to the target space; rejection SHALL leave the picture unchanged.

#### Scenario: 审批通过
- **WHEN** the admin approves a pending transfer
- **THEN** the picture belongs to the target space and the transfer status becomes approved

#### Scenario: 审批拒绝
- **WHEN** the admin rejects a pending transfer with a message
- **THEN** the picture stays in its original space and the transfer status becomes rejected

#### Scenario: 审批失败
- **WHEN** the target space was deleted, the quota is exhausted, or the picture no longer exists
- **THEN** the app leaves the transfer pending or failed and shows the backend reason

### Requirement: 流转记录与状态
The transfer detail SHALL show the picture, source space, target space, initiating user, reason, review status, review message, execution status, and creation time. The admin console SHALL provide filtered lists of pending and all transfers.

#### Scenario: 查看流转详情
- **WHEN** the admin opens a transfer record
- **THEN** the detail shows source, target, initiator, reason, review status, and execution status

#### Scenario: 待审队列
- **WHEN** the admin opens the pending queue
- **THEN** only records with review status pending are listed

#### Scenario: 全部记录筛选
- **WHEN** the admin filters by picture, source space, target space, user, or review status
- **THEN** the list returns matching records

### Requirement: 用户侧状态可见性
After initiating a transfer the user SHALL see the pending status for that record. A complete personal transfer history list is out of scope for this phase because the backend does not expose a non-admin list endpoint.

#### Scenario: 发起后查看状态
- **WHEN** the user returns to the picture after submitting a transfer
- **THEN** the app can show the latest known transfer status for that picture when it has the record identifier

#### Scenario: 无个人历史列表
- **WHEN** the user looks for a list of all their past transfers
- **THEN** the app does not present a misleading empty history and explains that transfer history is available to administrators in this phase
