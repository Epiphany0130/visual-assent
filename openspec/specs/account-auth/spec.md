# account-auth Specification

## Purpose

让访客完成注册、登录、会话恢复与登出，并根据账号角色与资源权限进入正确的页面和看到正确的入口。

## Requirements

### Requirement: 用户注册
The frontend SHALL provide a registration form with account, password, and password confirmation. It SHALL validate required fields, password length, and matching passwords, and SHALL surface backend errors such as a duplicate account inline.

#### Scenario: 注册成功
- **WHEN** the user submits a valid unused account and matching passwords
- **THEN** the app shows a success message and navigates to login with the account prefilled

#### Scenario: 两次密码不一致
- **WHEN** the confirmation differs from the password
- **THEN** the form blocks submission and shows a field-level error

#### Scenario: 账号已存在
- **WHEN** the backend rejects the account as already taken
- **THEN** the form keeps the entered account and shows the backend message

### Requirement: 用户登录
The frontend SHALL authenticate with account and password using the backend cookie session. On success it SHALL load the current user, close the login form, and redirect to the intended path when one was preserved.

#### Scenario: 登录成功回到原页面
- **WHEN** the user logs in after being redirected from a protected page
- **THEN** the app navigates back to the preserved path

#### Scenario: 登录成功后无原路径
- **WHEN** the user logs in without a preserved path
- **THEN** the app navigates to the my-spaces page

#### Scenario: 登录失败
- **WHEN** the backend rejects the credentials
- **THEN** the form remains on screen and shows a non-field-specific error message

### Requirement: 会话恢复
On application start the frontend SHALL request the current logged-in user once and SHALL restore the user state when the session is valid.

#### Scenario: 已有有效会话
- **WHEN** the app loads with a valid session cookie
- **THEN** the header shows the user avatar and the workspace routes are accessible without a login prompt

#### Scenario: 无有效会话
- **WHEN** the current-user request reports no session
- **THEN** the app treats the visitor as a guest without showing an error

#### Scenario: 会话请求失败
- **WHEN** the current-user request fails because of a network error
- **THEN** the app keeps the visitor in a guest state and offers a retry rather than blocking the page

### Requirement: 用户登出
The frontend SHALL let a logged-in user log out after a confirmation. Logging out SHALL clear the local user state and make protected pages inaccessible.

#### Scenario: 确认登出
- **WHEN** the user confirms logout
- **THEN** the app calls the logout endpoint, clears the user store, and navigates to the home page

#### Scenario: 登出后访问受保护页面
- **WHEN** a logged-out visitor opens a route that requires login
- **THEN** the router redirects to login instead of rendering the page

### Requirement: 角色与导航可见性
The frontend SHALL render the account menu for every visitor, SHALL show workspace entries only to logged-in users, and SHALL show the admin console entry only to users whose role is `admin`.

#### Scenario: 访客头部
- **WHEN** a guest views the public header
- **THEN** the header offers login and registration and does not show workspace or admin entries

#### Scenario: 普通用户头部
- **WHEN** a logged-in non-admin user views the header
- **THEN** the header offers the workspace entry and hides the admin console entry

#### Scenario: 管理员头部
- **WHEN** an admin user views the header
- **THEN** the header offers both the workspace entry and the admin console entry

### Requirement: 凭据安全
The frontend SHALL never store passwords in browser storage, never put credentials or session identifiers in the URL, and SHALL disable the submit action while an authentication request is in flight.

#### Scenario: 密码不落浏览器存储
- **WHEN** the user submits a login or registration form
- **THEN** the password exists only in component memory and is not written to local storage, session storage, or the URL

#### Scenario: 提交中防重复
- **WHEN** an authentication request is in flight
- **THEN** the submit button is disabled and a second submission cannot be triggered
