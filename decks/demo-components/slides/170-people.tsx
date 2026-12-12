import { defineSlide, Frame, PeopleTable } from 'slidelab'

// Invented sample names, none of them real.
export default defineSlide({
  title: 'People table',
  master: { section: 'Pages' },
  component: () => (
    <Frame title="The team">
      <PeopleTable
        columns={[{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'id', label: 'ID' }]}
        people={[
          { name: 'Sample Person A', role: 'Presents the model', id: '1001' },
          { name: 'Sample Person B', role: 'Builds the charts', id: '1002' },
          { name: 'Sample Person C', role: 'Checks the numbers', id: '1003' },
          { name: 'Sample Person D', role: 'Writes the report', id: '1004' },
        ]}
      />
    </Frame>
  ),
})
