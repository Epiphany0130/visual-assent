# ai-generation Specification

## Purpose

让登录用户优化提示词、提交异步 AI 生图任务、跟踪任务进度，并清楚知道生成结果会自动进入公共图库。

## Requirements

### Requirement: Prompt 优化
The AI page SHALL let a logged-in user enter a prompt of at most 500 characters and request an optimized version, showing the original and optimized text side by side and allowing the optimized text to replace the input.

#### Scenario: 优化成功
- **WHEN** the user submits a non-empty prompt within the length limit
- **THEN** the app shows the optimized prompt and an action to use it

#### Scenario: 采用优化结果
- **WHEN** the user activates "use optimized prompt"
- **THEN** the editor replaces its content with the optimized text and keeps it editable

#### Scenario: Prompt 过长
- **WHEN** the input exceeds 500 characters
- **THEN** the form blocks submission and shows the character limit

### Requirement: 生成参数与提交
The AI page SHALL let the user choose a supported image size and submit a generation task. The submit action SHALL be disabled while a task is being created to prevent duplicate tasks.

#### Scenario: 提交生成任务
- **WHEN** the user submits a valid prompt and size
- **THEN** the app creates a task, stores its identifier, and enters the generating state

#### Scenario: 重复提交
- **WHEN** a create-task request is in flight
- **THEN** the submit button is disabled and a second task cannot be created

#### Scenario: 空 Prompt
- **WHEN** the prompt is empty or whitespace only
- **THEN** the form blocks submission and explains that a prompt is required

### Requirement: 任务轮询
After submitting a task the app SHALL poll the task status at a short interval until the task succeeds or fails, and SHALL stop polling when the page is left or the task reaches a terminal state.

#### Scenario: 生成中
- **WHEN** the task status is pending or generating
- **THEN** the page shows an in-progress state and continues polling

#### Scenario: 生成成功
- **WHEN** the task status becomes successful
- **THEN** polling stops and the result image is rendered

#### Scenario: 生成失败
- **WHEN** the task status becomes failed
- **THEN** polling stops and the page shows the failure message returned by the task

#### Scenario: 离开页面
- **WHEN** the user navigates away from the AI page while a task is in progress
- **THEN** the app stops polling and does not update an unmounted page

### Requirement: 结果与入库提示
The result view SHALL show the generated image and SHALL state that the image has been stored in the public gallery. When the task returns a picture identifier, the app SHALL offer a link to that picture's detail page.

#### Scenario: 结果已入库
- **WHEN** the task succeeds with a picture identifier
- **THEN** the result card shows the image and a link to the picture detail page

#### Scenario: 结果尚未入库
- **WHEN** the task succeeds with an image URL but no picture identifier yet
- **THEN** the result card shows the image and a note that it is still being stored

#### Scenario: 再次生成
- **WHEN** the user activates "generate again"
- **THEN** the previous result stays visible while a new task is created with the same prompt and size

### Requirement: 失败与重试
A failed task SHALL display the backend failure message and SHALL offer a retry action that submits the same prompt and size as a new task. The app SHALL NOT promise cancellation because the backend does not expose one.

#### Scenario: 重试失败任务
- **WHEN** the user activates retry on a failed task
- **THEN** a new task is created with the same parameters and the page returns to the generating state

#### Scenario: 服务返回错误
- **WHEN** the create-task request itself fails
- **THEN** the page keeps the prompt and size and shows an actionable error

### Requirement: 本地任务历史
The AI page SHALL keep a local history of recent tasks with prompt, size, status, and result, SHALL allow reopening a past result, and SHALL allow clearing the local history.

#### Scenario: 查看最近任务
- **WHEN** the user returns to the AI page in the same browser
- **THEN** recent tasks are listed with their last known status

#### Scenario: 清除历史
- **WHEN** the user clears the local history and confirms
- **THEN** the recent task list becomes empty without affecting server-side tasks
