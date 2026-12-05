export default function ProjectField({
  projects, currentProject = '', value, onChange, disabled,
}: {
  projects: string[] | null;
  currentProject?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}) {
  if (projects === null) {
    return <input required name={onChange ? undefined : 'project'} maxLength={150}
      placeholder="e.g. Olson" value={value} defaultValue={onChange ? undefined : currentProject}
      onChange={onChange && (event => onChange(event.target.value))} />;
  }
  return (
    <select required name={onChange ? undefined : 'project'} value={value}
      defaultValue={onChange ? undefined : currentProject}
      onChange={onChange && (event => onChange(event.target.value))} disabled={disabled}>
      <option value="" disabled>{projects.length ? 'Select a project' : 'No active projects'}</option>
      {currentProject && !projects.includes(currentProject) &&
        <option value={currentProject}>{`${currentProject} (saved project)`}</option>}
      {projects.map(name => <option key={name} value={name}>{name}</option>)}
    </select>
  );
}
