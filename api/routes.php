<?php
/**
 * Таблица маршрутов API: метод, шаблон пути, обработчик [Контроллер, метод], требуемые роли.
 * Роли: null — без авторизации; [] — любой авторизованный сотрудник; ['admin'] — только администратор;
 * ['abonent'] — только абонент (личный кабинет).
 */

$router = new Router();

$staff = [];          // admin и operator
$admin = ['admin'];
$abonent = ['abonent']; // личный кабинет на публичном сайте

// Служебное
$router->get('/', [IndexController::class, 'index'], null);

// Аутентификация
$router->post('/auth/login', [AuthController::class, 'login'], null);
$router->post('/auth/logout', [AuthController::class, 'logout'], $staff);
$router->get('/auth/me', [AuthController::class, 'me'], $staff);

// Личный кабинет абонента (публичный сайт): только свои счётчики, показания и квитанции
$router->post('/cabinet/login', [CabinetController::class, 'login'], null);
$router->post('/cabinet/logout', [CabinetController::class, 'logout'], $abonent);
$router->get('/cabinet/me', [CabinetController::class, 'me'], $abonent);
$router->get('/cabinet/summary', [CabinetController::class, 'summary'], $abonent);
$router->get('/cabinet/meters', [CabinetController::class, 'meters'], $abonent);
$router->get('/cabinet/readings', [CabinetController::class, 'readings'], $abonent);
$router->post('/cabinet/readings', [CabinetController::class, 'submit'], $abonent);
$router->post('/cabinet/readings/{id}/photo', [CabinetController::class, 'uploadPhoto'], $abonent);
$router->get('/cabinet/receipts', [CabinetController::class, 'receipts'], $abonent);
$router->get('/cabinet/receipts/{id}', [CabinetController::class, 'receipt'], $abonent);
$router->get('/cabinet/notifications', [CabinetController::class, 'notifications'], $abonent);

// Дашборд
$router->get('/dashboard', [DashboardController::class, 'index'], $staff);

// Аналитика (ПР №12)
$router->get('/stats/overview', [StatsController::class, 'overview'], $staff);
$router->get('/stats/monthly', [StatsController::class, 'monthly'], $staff);
$router->get('/stats/top', [StatsController::class, 'top'], $staff);
$router->get('/stats/activity', [StatsController::class, 'activity'], $staff);

// Показания
$router->get('/readings', [ReadingsController::class, 'index'], $staff);
$router->post('/readings', [ReadingsController::class, 'store'], $staff);
$router->get('/readings/{id}', [ReadingsController::class, 'show'], $staff);
$router->put('/readings/{id}', [ReadingsController::class, 'update'], $staff);
$router->patch('/readings/{id}/status', [ReadingsController::class, 'setStatus'], $staff);
$router->delete('/readings/{id}', [ReadingsController::class, 'destroy'], $staff);
$router->post('/readings/{id}/photo', [ReadingsController::class, 'uploadPhoto'], $staff);     // ПР №10
$router->delete('/readings/{id}/photo', [ReadingsController::class, 'deletePhoto'], $staff);   // ПР №10

// Счётчики
$router->get('/meters', [MetersController::class, 'index'], $staff);
$router->post('/meters', [MetersController::class, 'store'], $staff);
$router->get('/meters/{id}', [MetersController::class, 'show'], $staff);
$router->put('/meters/{id}', [MetersController::class, 'update'], $staff);
$router->delete('/meters/{id}', [MetersController::class, 'destroy'], $staff);

// Пользователи
$router->get('/users', [UsersController::class, 'index'], $staff);
$router->post('/users', [UsersController::class, 'store'], $admin);                   // ПР №11: новый сотрудник
$router->get('/users/{id}', [UsersController::class, 'show'], $staff);
$router->put('/users/{id}', [UsersController::class, 'update'], $staff);
$router->put('/users/{id}/role', [UsersController::class, 'setRole'], $admin);
$router->delete('/users/{id}', [UsersController::class, 'destroy'], $admin);

// Журнал действий сотрудников (ПР №11) — только администратор
$router->get('/audit-log', [AuditController::class, 'index'], $admin);

// Уведомления
$router->get('/notifications', [NotificationsController::class, 'index'], $staff);
$router->post('/notifications', [NotificationsController::class, 'store'], $staff);

// Тарифы (изменять может только администратор)
$router->get('/tariffs', [TariffsController::class, 'index'], $staff);
$router->post('/tariffs', [TariffsController::class, 'store'], $admin);
$router->get('/tariffs/{id}', [TariffsController::class, 'show'], $staff);
$router->put('/tariffs/{id}', [TariffsController::class, 'update'], $admin);
$router->delete('/tariffs/{id}', [TariffsController::class, 'destroy'], $admin);

// Квитанции
$router->get('/receipts', [ReceiptsController::class, 'index'], $staff);
$router->get('/receipts/{id}', [ReceiptsController::class, 'show'], $staff);
$router->put('/receipts/{id}', [ReceiptsController::class, 'update'], $staff);

return $router;
