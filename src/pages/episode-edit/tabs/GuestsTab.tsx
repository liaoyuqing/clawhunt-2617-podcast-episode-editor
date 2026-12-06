import { useEffect, useMemo, useState } from 'react';
import { Button, Input, MessagePlugin, Select, Table, Tag } from 'tdesign-react';
import type { PrimaryTableCol } from 'tdesign-react';
import { useEpisodeStore } from '../../../state/episodeStore';
import type { DraftGuest } from '../../../state/episodeStore';
import { isFieldEditable } from '../../../shared/permissions';
import { fetchAuthorizations, fetchMemberOrgs } from '../../../api/client';
import type { AuthorizationDoc, GuestRole, MemberOrg } from '../../../api/types';
import { GUEST_ROLES } from '../../../api/types';

// 嘉宾标签。
//
// 行状态只看 authorization_id：为空即「未关联授权书」，整行标红并附一行文案；
// 关联成功后立刻取消标红（成对可验）。会员企业用可搜索的选择器，
// 选中时把 member_org_id 与名称快照一起写进该行，列表改名不影响历史行显示。

export function GuestsTab(): JSX.Element {
  const store = useEpisodeStore();
  const guests = store.draft.guests;
  const canEdit = isFieldEditable('guests', store.status);
  const [options, setOptions] = useState<MemberOrg[]>([]);
  const [keyword, setKeyword] = useState('');
  const [authorizations, setAuthorizations] = useState<AuthorizationDoc[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    fetchAuthorizations()
      .then(setAuthorizations)
      .catch(() => setAuthorizations([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSearching(true);
    fetchMemberOrgs(keyword)
      .then((list) => {
        if (!cancelled) setOptions(list);
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [keyword]);

  const missingAuthCount = useMemo(() => guests.filter((guest) => !guest.authorization_id).length, [guests]);

  const update = (index: number, patch: Partial<DraftGuest>): void => {
    store.setGuests(guests.map((guest, cursor) => (cursor === index ? { ...guest, ...patch } : guest)));
  };

  const columns: PrimaryTableCol<DraftGuest>[] = [
    {
      colKey: 'member_org_name',
      title: '会员企业',
      width: 260,
      cell: (params) => (
        <Select
          filterable
          disabled={!canEdit}
          value={guests[params.rowIndex]?.member_org_id || undefined}
          options={options.map((org) => ({ label: org.name + ' · ' + org.industry, value: org.id }))}
          placeholder="搜索会员企业"
          loading={searching}
          data-testid={'guest-org-' + params.rowIndex}
          onSearch={(value: string) => setKeyword(value)}
          onChange={(value) => {
            const id = String(Array.isArray(value) ? value[0] : value);
            const picked = options.find((org) => org.id === id);
            update(params.rowIndex, { member_org_id: id, member_org_name: picked?.name ?? '' });
          }}
        />
      ),
    },
    {
      colKey: 'display_name',
      title: '显示名',
      width: 150,
      cell: (params) => (
        <Input
          value={guests[params.rowIndex]?.display_name ?? ''}
          readOnly={!canEdit}
          data-testid={'guest-name-' + params.rowIndex}
          onChange={(value) => update(params.rowIndex, { display_name: String(value) })}
        />
      ),
    },
    {
      colKey: 'title',
      title: '头衔',
      width: 160,
      cell: (params) => (
        <Input
          value={guests[params.rowIndex]?.title ?? ''}
          readOnly={!canEdit}
          data-testid={'guest-title-' + params.rowIndex}
          onChange={(value) => update(params.rowIndex, { title: String(value) })}
        />
      ),
    },
    {
      colKey: 'role',
      title: '角色',
      width: 150,
      cell: (params) => (
        <Select
          value={guests[params.rowIndex]?.role}
          disabled={!canEdit}
          options={GUEST_ROLES}
          data-testid={'guest-role-' + params.rowIndex}
          onChange={(value) => update(params.rowIndex, { role: value as GuestRole })}
        />
      ),
    },
    {
      colKey: 'authorization',
      title: '授权书',
      cell: (params) => {
        const guest = guests[params.rowIndex];
        return (
          <div className="auth-cell" data-testid={'guest-auth-' + params.rowIndex}>
            <Select
              value={guest?.authorization_id ?? undefined}
              disabled={!canEdit}
              placeholder="未关联授权书"
              options={authorizations.map((doc) => ({ label: doc.name, value: doc.id }))}
              data-testid={'guest-auth-select-' + params.rowIndex}
              onChange={(value) => {
                const id = String(Array.isArray(value) ? value[0] : value);
                const doc = authorizations.find((item) => item.id === id);
                update(params.rowIndex, { authorization_id: id, authorization_name: doc?.name ?? null });
              }}
            />
            {!guest?.authorization_id ? (
              <span className="auth-missing" data-testid={'guest-auth-missing-' + params.rowIndex}>
                未关联授权书
              </span>
            ) : (
              <Tag theme="success" variant="light">
                已关联
              </Tag>
            )}
          </div>
        );
      },
    },
    {
      colKey: 'op',
      title: '',
      width: 90,
      cell: (params) => (
        <Button
          theme="danger"
          variant="text"
          disabled={!canEdit}
          data-testid={'guest-remove-' + params.rowIndex}
          onClick={() => store.setGuests(guests.filter((_, cursor) => cursor !== params.rowIndex))}
        >
          删除
        </Button>
      ),
    },
  ];

  const missingRows = guests.map((guest, index) => ({ guest, index })).filter((entry) => !entry.guest.authorization_id);

  return (
    <div className="tab-body" data-testid="tab-guests">
      <div className="chapter-toolbar">
        <Button
          theme="default"
          variant="outline"
          disabled={!canEdit}
          data-testid="guest-add"
          onClick={() =>
            store.setGuests([
              ...guests,
              {
                member_org_id: '',
                member_org_name: '',
                display_name: '',
                title: '',
                role: 'guest',
                authorization_id: null,
                authorization_name: null,
              },
            ])
          }
        >
          添加嘉宾
        </Button>
        <Button
          theme="primary"
          variant="outline"
          disabled={!canEdit}
          data-testid="guest-link-auth"
          onClick={() => {
            const target = missingRows[0];
            if (!target) {
              MessagePlugin.info('所有嘉宾都已关联授权书');
              return;
            }
            const doc = authorizations[0];
            if (!doc) return;
            update(target.index, { authorization_id: doc.id, authorization_name: doc.name });
            MessagePlugin.success('已为第 ' + (target.index + 1) + ' 行关联授权书');
          }}
        >
          为第一个未关联的嘉宾关联授权书
        </Button>
        <span className="hint" data-testid="guest-missing-count" data-count={missingAuthCount}>
          {missingAuthCount > 0 ? missingAuthCount + ' 行未关联授权书' : '授权书已齐'}
        </span>
      </div>

      <div data-testid="guest-table">
        <Table<DraftGuest>
          rowKey="display_name"
          data={guests}
          columns={columns}
          size="small"
          rowClassName={({ row }) => (row.authorization_id ? 'guest-row' : 'guest-row guest-row--missing-auth')}
          rowAttributes={({ row, rowIndex }) => ({
            'data-status': row.authorization_id ? 'authorized' : 'missing-auth',
            'data-testid': 'guest-row-' + rowIndex,
          })}
          empty={'还没有嘉宾。'}
        />
      </div>

      <p className="hint">
        未关联授权书的行整行标红（data-status=missing-auth），关联后立即恢复正常样式。
      </p>
    </div>
  );
}
