const {
  createUser,
  getUserById,
  getAllUsers,
  getActiveUsers,
  getUsersSortedByName,
  deleteUser,
  updateUserStatus,
  resetUsers,
} = require('./src/service');

beforeEach(() => {
  resetUsers();
});

describe('User Service', () => {
  describe('createUser', () => {
    test('应该成功创建用户', () => {
      const user = createUser({
        name: '张三',
        email: 'zhangsan@example.com',
      });

      expect(user.id).toBe(1);
      expect(user.name).toBe('张三');
      expect(user.email).toBe('zhangsan@example.com');
      expect(user.status).toBe('active');
    });

    test('无效的邮箱应该抛出错误', () => {
      expect(() => {
        createUser({ name: '李四', email: 'invalid-email' });
      }).toThrow('邮箱格式无效');
    });

    test('空用户名应该抛出错误', () => {
      expect(() => {
        createUser({ name: '', email: 'test@example.com' });
      }).toThrow('用户名不能为空');
    });

    test('valid email formats should pass', () => {
      createUser({ name: 'User1', email: 'user@example.com' });
      createUser({ name: 'User2', email: 'test.user@domain.co.uk' });
      createUser({ name: 'User3', email: 'name+tag@company.org' });

      const all = getAllUsers();
      expect(all.length).toBe(3);
    });
  });

  describe('getUserById', () => {
    test('应该返回存在的用户', () => {
      createUser({ name: '王五', email: 'wangwu@example.com' });
      const user = getUserById(1);
      expect(user).toBeDefined();
      expect(user!.name).toBe('王五');
    });

    test('不存在的用户应该返回 undefined', () => {
      const user = getUserById(999);
      expect(user).toBeUndefined();
    });
  });

  describe('getActiveUsers', () => {
    test('应该只返回活跃用户', () => {
      createUser({ name: 'Active', email: 'active@example.com', status: 'active' });
      createUser({ name: 'Inactive', email: 'inactive@example.com', status: 'inactive' });
      createUser({ name: 'Suspended', email: 'suspended@example.com', status: 'suspended' });

      const activeUsers = getActiveUsers();
      expect(activeUsers.length).toBe(1);
      expect(activeUsers[0].name).toBe('Active');
    });
  });

  describe('getUsersSortedByName', () => {
    test('应该按名字升序排列', () => {
      createUser({ name: 'Charlie', email: 'charlie@example.com' });
      createUser({ name: 'Alice', email: 'alice@example.com' });
      createUser({ name: 'Bob', email: 'bob@example.com' });

      const sorted = getUsersSortedByName();
      expect(sorted[0].name).toBe('Alice');
      expect(sorted[1].name).toBe('Bob');
      expect(sorted[2].name).toBe('Charlie');
    });
  });

  describe('deleteUser', () => {
    test('应该成功删除用户', () => {
      createUser({ name: 'Test', email: 'test@example.com' });
      const result = deleteUser(1);
      expect(result).toBe(true);
      expect(getAllUsers().length).toBe(0);
    });

    test('删除不存在的用户应该返回 false', () => {
      const result = deleteUser(999);
      expect(result).toBe(false);
    });
  });

  describe('updateUserStatus', () => {
    test('应该更新用户状态', () => {
      createUser({ name: 'Test', email: 'test@example.com' });
      const updated = updateUserStatus(1, 'suspended');
      expect(updated).toBeDefined();
      expect(updated!.status).toBe('suspended');
    });
  });
});